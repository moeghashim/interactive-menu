import type { MenuFile } from '../shared/menuFile';

const ttsModels = ['gemini-2.5-flash-preview-tts', 'gemini-2.5-pro-preview-tts'];
export const liveModel = 'gemini-2.5-flash-native-audio-preview-12-2025';

function fromBase64(data: string): Uint8Array {
  const binary = atob(data);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

/** Wraps Gemini's 24 kHz mono 16-bit PCM in a WAV header */
function wav(pcm: Uint8Array): Uint8Array<ArrayBuffer> {
  const file = new Uint8Array(44 + pcm.length);
  const view = new DataView(file.buffer);
  const ascii = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i++) file[offset + i] = text.charCodeAt(i);
  };
  ascii(0, 'RIFF');
  view.setUint32(4, 36 + pcm.length, true);
  ascii(8, 'WAVEfmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, 24000, true);
  view.setUint32(28, 48000, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  ascii(36, 'data');
  view.setUint32(40, pcm.length, true);
  file.set(pcm, 44);
  return file;
}

export async function speak(key: string, text: string, voiceName: string, style: string): Promise<Uint8Array<ArrayBuffer>> {
  let failure = 'Gemini TTS returned no audio';
  for (const model of ttsModels) {
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: `${style}: ${text}` }] }],
        generationConfig: {
          responseModalities: ['AUDIO'],
          speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName } } },
        },
      }),
    });
    if (!response.ok) {
      failure = `${model} answered ${response.status}`;
      if (response.status === 429 || response.status >= 500) continue;
      break;
    }
    const body = (await response.json()) as {
      candidates?: { content?: { parts?: { inlineData?: { data?: string } }[] } }[];
    };
    const data = body.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data)?.inlineData?.data;
    if (data) return wav(fromBase64(data));
  }
  throw new Error(failure);
}

function listenerInstruction(menu: MenuFile): string {
  const words = [
    ...menu.items.map((i) => i.name),
    ...(menu.optionGroups ?? []).flatMap((g) => g.choices.map((c) => c.label)),
    ...(menu.extras ?? []).map((e) => e.label),
    ...(menu.dietaryRules ?? []).map((r) => r.label),
    ...(menu.allergens ?? []).map((a) => a.label),
  ];
  return `You are a silent transcription listener at ${menu.restaurant.name}. Words guests may say: ${words.join(', ')}. Listen silently without responding.`;
}

interface WorkerSocket {
  accept(): void;
  send(data: string | ArrayBuffer): void;
  close(code?: number, reason?: string): void;
  addEventListener(type: 'message', listener: (event: { data: unknown }) => void | Promise<void>): void;
  addEventListener(type: 'close' | 'error', listener: () => void): void;
  readyState: number;
}

/**
 * Relays a guest's microphone (16 kHz PCM frames) to Gemini Live and sends back what it hears,
 * as `{type: 'delta'}` and `{type: 'turn_complete'}` messages.
 */
export async function bridgeLive(guest: WorkerSocket, key: string, menu: MenuFile): Promise<void> {
  guest.accept();
  const say = (message: unknown) => {
    if (guest.readyState === 1) guest.send(JSON.stringify(message));
  };
  const upstream = await fetch(
    `https://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent?key=${encodeURIComponent(key)}`,
    { headers: { Upgrade: 'websocket' } },
  );
  const gemini = (upstream as unknown as { webSocket: WorkerSocket | null }).webSocket;
  if (!gemini) {
    say({ type: 'error', code: 'connect_failed', message: `Gemini Live refused the connection (${upstream.status})` });
    guest.close();
    return;
  }
  gemini.accept();
  let ready = false;
  const pending: string[] = [];
  gemini.send(
    JSON.stringify({
      setup: {
        model: `models/${liveModel}`,
        generationConfig: { responseModalities: ['AUDIO'] },
        inputAudioTranscription: {},
        realtimeInputConfig: {
          automaticActivityDetection: {
            disabled: false,
            startOfSpeechSensitivity: 'START_SENSITIVITY_HIGH',
            endOfSpeechSensitivity: 'END_SENSITIVITY_HIGH',
            prefixPaddingMs: 200,
            silenceDurationMs: 450,
          },
        },
        systemInstruction: { parts: [{ text: listenerInstruction(menu) }] },
      },
    }),
  );
  gemini.addEventListener('message', async (event) => {
    const data = event.data;
    const raw =
      typeof data === 'string' ? data : data instanceof Blob ? await data.text() : new TextDecoder().decode(data as ArrayBuffer);
    const message = JSON.parse(raw) as {
      setupComplete?: unknown;
      serverContent?: { inputTranscription?: { text?: string }; turnComplete?: boolean };
    };
    if (message.setupComplete) {
      ready = true;
      say({ type: 'ready', model: liveModel });
      for (const frame of pending.splice(0)) gemini.send(frame);
    }
    const heard = message.serverContent?.inputTranscription?.text;
    if (heard) say({ type: 'delta', delta: heard });
    if (message.serverContent?.turnComplete) say({ type: 'turn_complete' });
  });
  gemini.addEventListener('close', () => {
    say({ type: 'error', code: 'closed', message: 'Gemini Live closed the connection' });
    guest.close();
  });
  guest.addEventListener('message', async (event) => {
    const data = event.data;
    if (typeof data === 'string') return;
    const bytes = new Uint8Array(data instanceof Blob ? await data.arrayBuffer() : (data as ArrayBuffer));
    const frame = JSON.stringify({ realtimeInput: { audio: { data: toBase64(bytes), mimeType: 'audio/pcm;rate=16000' } } });
    if (ready) gemini.send(frame);
    else if (pending.length < 40) pending.push(frame);
  });
  guest.addEventListener('close', () => gemini.close());
}
