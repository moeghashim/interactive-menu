import 'dotenv/config';
import crypto from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  EndSensitivity,
  GoogleGenAI,
  Modality,
  StartSensitivity,
  type Session,
} from '@google/genai';
import WebSocket, { WebSocketServer } from 'ws';
import { decideCafeLocally, decideCafeWithJev } from './cafeJev.js';
import { decideLocally, decideWithJev } from './jev.js';
import { decideMexicanLocally, decideMexicanWithJev } from './mexicanJev.js';
import type { CafeDecideRequest } from '../shared/cafeMenu.js';
import type { DecideRequest } from '../shared/menu.js';
import type { MexicanDecideRequest } from '../shared/mexicanMenu.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const TTS_CACHE_DIR = path.join(__dirname, '.tts-cache');
mkdirSync(TTS_CACHE_DIR, { recursive: true });

const PORT = Number(process.env.PORT || 3001);
const DEFAULT_GEMINI_LIVE_MODEL =
  process.env.GEMINI_LIVE_MODEL || 'gemini-2.5-flash-native-audio-preview-12-2025';

function getEnvGeminiKey(): string {
  const k = (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '').trim();
  return k.length >= 20 && !k.includes('...') && !k.includes('your-') ? k : '';
}

function sendJson(res: http.ServerResponse, status: number, payload: unknown) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-TypeSafe-Api-Key, X-Gemini-Api-Key',
  });
  res.end(JSON.stringify(payload));
}

/** Wrap raw 24kHz mono 16-bit PCM from Gemini TTS in a standard WAV header */
function pcm24kToWav(pcm: Buffer): Buffer {
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20); // PCM
  header.writeUInt16LE(1, 22); // mono
  header.writeUInt32LE(24000, 24);
  header.writeUInt32LE(24000 * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]);
}

// Cache generated Gemini TTS clips in memory so previews & replays are instant
const ttsCache = new Map<string, Buffer>();

async function readBody(req: http.IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
  }
  return Buffer.concat(chunks).toString('utf-8');
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, X-TypeSafe-Api-Key, X-Gemini-Api-Key',
    });
    res.end();
    return;
  }

  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);

  if (req.method === 'GET' && url.pathname === '/api/health') {
    const hasGeminiKey = Boolean(getEnvGeminiKey());
    sendJson(res, 200, {
      ok: true,
      hasEnvKey: Boolean(process.env.TYPESAFE_API_KEY?.trim()),
      hasGeminiKey,
      sttModel: DEFAULT_GEMINI_LIVE_MODEL,
      model: process.env.TYPESAFE_API_KEY?.trim() ? 'jev-latest' : 'local-calibrated-demo',
    });
    return;
  }

  if (req.method === 'POST' && url.pathname === '/api/decide') {
    try {
      const raw = await readBody(req);
      const payload = JSON.parse(raw) as DecideRequest;
      const headerKey = req.headers['x-typesafe-api-key'];
      const apiKey =
        (typeof headerKey === 'string' && headerKey.trim()) ||
        process.env.TYPESAFE_API_KEY?.trim() ||
        '';

      if (apiKey) {
        try {
          const result = await decideWithJev(payload, apiKey);
          sendJson(res, 200, result);
          return;
        } catch (err) {
          console.error('[jev] API error, falling back to local mode:', err);
          const fallback = decideLocally(payload);
          sendJson(res, 200, {
            ...fallback,
            summary: fallback.summary
              ? `${fallback.summary} (Jev fallback)`
              : undefined,
          });
          return;
        }
      }

      const localResult = decideLocally(payload);
      sendJson(res, 200, localResult);
      return;
    } catch (err) {
      console.error('[server] /api/decide error:', err);
      sendJson(res, 400, { error: 'Invalid request payload' });
      return;
    }
  }

  if (req.method === 'POST' && url.pathname === '/api/cafe/decide') {
    try {
      const raw = await readBody(req);
      const payload = JSON.parse(raw) as CafeDecideRequest;
      const headerKey = req.headers['x-typesafe-api-key'];
      const apiKey =
        (typeof headerKey === 'string' && headerKey.trim()) ||
        process.env.TYPESAFE_API_KEY?.trim() ||
        '';

      if (apiKey) {
        try {
          const result = await decideCafeWithJev(payload, apiKey);
          sendJson(res, 200, result);
          return;
        } catch (err) {
          console.error('[jev-cafe] API error, falling back to local mode:', err);
          sendJson(res, 200, decideCafeLocally(payload));
          return;
        }
      }

      sendJson(res, 200, decideCafeLocally(payload));
      return;
    } catch (err) {
      console.error('[server] /api/cafe/decide error:', err);
      sendJson(res, 400, { error: 'Invalid cafe request payload' });
      return;
    }
  }

  if (req.method === 'POST' && url.pathname === '/api/mexican/decide') {
    try {
      const raw = await readBody(req);
      const payload = JSON.parse(raw) as MexicanDecideRequest;
      const headerKey = req.headers['x-typesafe-api-key'];
      const apiKey =
        (typeof headerKey === 'string' && headerKey.trim()) ||
        process.env.TYPESAFE_API_KEY?.trim() ||
        '';

      if (apiKey) {
        try {
          const result = await decideMexicanWithJev(payload, apiKey);
          sendJson(res, 200, result);
          return;
        } catch (err) {
          console.error('[jev-mexican] API error, falling back to local mode:', err);
          sendJson(res, 200, decideMexicanLocally(payload));
          return;
        }
      }

      sendJson(res, 200, decideMexicanLocally(payload));
      return;
    } catch (err) {
      console.error('[server] /api/mexican/decide error:', err);
      sendJson(res, 400, { error: 'Invalid mexican request payload' });
      return;
    }
  }

  if (req.method === 'POST' && url.pathname === '/api/tts') {
    try {
      const raw = await readBody(req);
      const { text, voiceName = 'Puck', lang = 'en-US', ttsStyle } = JSON.parse(raw) as {
        text?: string;
        voiceName?: string;
        lang?: string;
        ttsStyle?: string;
      };
      if (!text?.trim()) {
        sendJson(res, 400, { error: 'Missing text' });
        return;
      }

      const headerKey = req.headers['x-gemini-api-key'];
      const geminiKey =
        (typeof headerKey === 'string' && headerKey.trim()) || getEnvGeminiKey();

      if (!geminiKey) {
        sendJson(res, 400, { error: 'No GEMINI_API_KEY configured for Gemini TTS' });
        return;
      }

      const styleLine =
        ttsStyle?.trim() ||
        `Speak naturally like a real customer ordering at a burger counter (${lang})`;
      const cacheKey = `${voiceName}:${lang}:${styleLine}:${text.trim()}`;
      const cacheFile = path.join(
        TTS_CACHE_DIR,
        `${crypto.createHash('sha1').update(cacheKey).digest('hex')}.wav`,
      );
      let wav = ttsCache.get(cacheKey);
      if (!wav && existsSync(cacheFile)) {
        wav = readFileSync(cacheFile);
        ttsCache.set(cacheKey, wav);
      }
      if (!wav) {
        const ai = new GoogleGenAI({
          apiKey: geminiKey,
          httpOptions: { apiVersion: 'v1beta' },
        });
        const ttsModels = ['gemini-2.5-flash-preview-tts', 'gemini-2.5-pro-preview-tts'];
        let base64: string | undefined;
        let lastErr: Error | null = null;

        for (const ttsModel of ttsModels) {
          try {
            const response = await ai.models.generateContent({
              model: ttsModel,
              contents: [
                {
                  role: 'user',
                  parts: [
                    {
                      text: `${styleLine}: ${text.trim()}`,
                    },
                  ],
                },
              ],
              config: {
                responseModalities: [Modality.AUDIO],
                speechConfig: {
                  voiceConfig: {
                    prebuiltVoiceConfig: { voiceName },
                  },
                },
              },
            });

            const part = response.candidates?.[0]?.content?.parts?.find(
              (p) => p.inlineData?.data,
            );
            base64 = part?.inlineData?.data;
            if (base64) break;
          } catch (err) {
            lastErr = err as Error;
            const msg = lastErr.message || '';
            if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) {
              console.warn(`[gemini-tts] ${ttsModel} hit 429, trying next TTS model...`);
              continue;
            }
            throw err;
          }
        }

        if (!base64) {
          if (lastErr) throw lastErr;
          sendJson(res, 502, { error: 'Gemini TTS returned no audio data' });
          return;
        }
        const pcm = Buffer.from(base64, 'base64');
        wav = pcm24kToWav(pcm);
        ttsCache.set(cacheKey, wav);
        try {
          writeFileSync(cacheFile, wav);
        } catch {
          // ignore disk write errors
        }
      }

      res.writeHead(200, {
        'Content-Type': 'audio/wav',
        'Content-Length': wav.length,
        'Access-Control-Allow-Origin': '*',
      });
      res.end(wav);
      return;
    } catch (err) {
      const msg = (err as Error).message || 'Gemini TTS failed';
      console.error('[gemini-tts] error:', msg);
      const isQuota = msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED');
      sendJson(res, isQuota ? 429 : 500, {
        error: isQuota
          ? 'Gemini TTS free-tier limit (10 requests/day) reached. Add billing in AI Studio or wait for quota reset.'
          : msg,
        quotaExceeded: isQuota,
      });
      return;
    }
  }

  sendJson(res, 404, { error: 'Not found' });
});

// Dedicated WebSocket proxy for Google Gemini Live API (/ws/transcribe)
const wss = new WebSocketServer({ noServer: true });

server.on('upgrade', (req, socket, head) => {
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  if (url.pathname === '/ws/transcribe') {
    wss.handleUpgrade(req, socket, head, (clientWs) => {
      wss.emit('connection', clientWs, req);
    });
  } else {
    socket.destroy();
  }
});

wss.on('connection', async (clientWs, req) => {
  const reqUrl = new URL(req.url || '/ws/transcribe', `http://${req.headers.host || 'localhost'}`);
  const queryKey = reqUrl.searchParams.get('apiKey')?.trim();
  const requestedModel = reqUrl.searchParams.get('model')?.trim() || DEFAULT_GEMINI_LIVE_MODEL;
  const kioskParam = reqUrl.searchParams.get('kiosk');
  const kioskMode =
    kioskParam === 'cafe' ? 'cafe' : kioskParam === 'mexican' ? 'mexican' : 'burgers';
  const geminiKey = queryKey || getEnvGeminiKey();

  if (!geminiKey) {
    clientWs.send(
      JSON.stringify({
        type: 'error',
        code: 'missing_key',
        message: 'No Gemini API key set. Click Settings in the top-right to paste your GEMINI_API_KEY.',
      }),
    );
    clientWs.close();
    return;
  }

  console.log(`[gemini-live] connecting (model: ${requestedModel})`);

  let session: Session | null = null;
  let closed = false;
  let audioChunks = 0;
  const pendingAudio: Buffer[] = [];

  clientWs.on('message', (msg, isBinary) => {
    if (!isBinary || closed) return;
    const buf = Buffer.isBuffer(msg) ? msg : Buffer.from(msg as ArrayBuffer);
    audioChunks++;
    if (audioChunks === 1 || audioChunks % 50 === 0) {
      console.log(`[gemini-live] audio chunk #${audioChunks} (${buf.length} bytes, session=${Boolean(session)})`);
    }
    if (session) {
      try {
        session.sendRealtimeInput({
          audio: {
            data: buf.toString('base64'),
            mimeType: 'audio/pcm;rate=16000',
          },
        });
      } catch (err) {
        console.error('[gemini-live] sendRealtimeInput error:', err);
      }
    } else if (pendingAudio.length < 40) {
      pendingAudio.push(buf);
    }
  });

  clientWs.on('close', () => {
    closed = true;
    try {
      session?.close();
    } catch {
      // ignore
    }
    session = null;
  });

  try {
    // Gemini Live BidiGenerateContent lives on v1beta (SDK v3+ defaults to v1 -> 404)
    const ai = new GoogleGenAI({
      apiKey: geminiKey,
      httpOptions: { apiVersion: 'v1beta' },
    });
    const liveSession = await ai.live.connect({
      model: requestedModel,
      config: {
        responseModalities: [Modality.AUDIO],
        inputAudioTranscription: {},
        realtimeInputConfig: {
          automaticActivityDetection: {
            disabled: false,
            startOfSpeechSensitivity: StartSensitivity.START_SENSITIVITY_HIGH,
            endOfSpeechSensitivity: EndSensitivity.END_SENSITIVITY_HIGH,
            prefixPaddingMs: 200,
            silenceDurationMs: 450,
          },
        },
        systemInstruction:
          kioskMode === 'cafe'
            ? 'You are a silent transcription listener for a specialty cafe (drinks: Matcha, Karak Tea, Iced Tea, Latte, Cortado; options: hot, iced, whole milk, oat milk, almond milk, no milk, no sugar, less sugar, regular sugar, extra sugar, regular caffeine, decaf, extra shot; tip: 10%, 15%, 20%, no tip). Listen silently without responding.'
            : kioskMode === 'mexican'
              ? 'You are a silent transcription listener for a Mexican restaurant (dishes: Tableside Guacamole, Elote Street Corn, Birria Quesa-Tacos, Chicken Mole Poblano, Churros con Cajeta, Rum Tres Leches Cake; dietary/allergy queries: halal, kosher, no pork, no alcohol, nuts, dairy, gluten, egg, sesame, vegan, mild, medium, spicy, medium rare, well done). Listen silently without responding.'
              : 'You are a silent transcription listener for a burger kiosk (burgers: Classic Smash, Truffle Swiss, Nashville Crispy Chicken, Smoky BBQ Bacon; sides: Crispy Fries, Mashed Potato, Apple Pie; drinks: Cola, Sprite, Sparkling Water, Milkshake). Listen silently without responding.',
      },
      callbacks: {
        onopen: () => {
          console.log(`[gemini-live] connected (${requestedModel})`);
          if (clientWs.readyState === WebSocket.OPEN) {
            clientWs.send(JSON.stringify({ type: 'ready', model: requestedModel }));
          }
        },
        onmessage: (message) => {
          if (clientWs.readyState !== WebSocket.OPEN) return;
          const sc = message.serverContent;
          const transcriptText = sc?.inputTranscription?.text;
          if (transcriptText) {
            console.log(`[gemini-live] transcript: ${JSON.stringify(transcriptText)}`);
            clientWs.send(JSON.stringify({ type: 'delta', delta: transcriptText }));
          }
          if (sc?.turnComplete) {
            clientWs.send(JSON.stringify({ type: 'turn_complete' }));
          }
        },
        onerror: (err) => {
          const msg = err?.message || 'Gemini Live API error';
          console.error('[gemini-live] error:', msg);
          if (clientWs.readyState === WebSocket.OPEN) {
            clientWs.send(JSON.stringify({ type: 'error', code: 'live_error', message: msg }));
            clientWs.close();
          }
        },
        onclose: (evt) => {
          const reason = evt?.reason || '';
          console.log(`[gemini-live] closed (code=${evt?.code ?? 'none'} ${reason})`);
          if (!closed && clientWs.readyState === WebSocket.OPEN) {
            if (reason) {
              clientWs.send(
                JSON.stringify({
                  type: 'error',
                  code: 'closed',
                  message: `Gemini Live closed: ${reason}`,
                }),
              );
            }
            clientWs.close();
          }
        },
      },
    });

    if (closed) {
      liveSession.close();
      return;
    }

    session = liveSession;
    for (const buf of pendingAudio) {
      session.sendRealtimeInput({
        audio: {
          data: buf.toString('base64'),
          mimeType: 'audio/pcm;rate=16000',
        },
      });
    }
    pendingAudio.length = 0;
  } catch (err) {
    const msg = (err as Error).message || 'Failed to connect to Gemini Live API';
    console.error('[gemini-live] connect failed:', msg);
    if (clientWs.readyState === WebSocket.OPEN) {
      clientWs.send(JSON.stringify({ type: 'error', code: 'connect_failed', message: msg }));
      clientWs.close();
    }
  }
});

server.listen(PORT, () => {
  console.log(
    `[jevtore-server] listening on http://localhost:${PORT} (jev: ${
      process.env.TYPESAFE_API_KEY ? 'Live Jev' : 'Local Demo'
    }, stt: Gemini Live ${DEFAULT_GEMINI_LIVE_MODEL})`,
  );
});
