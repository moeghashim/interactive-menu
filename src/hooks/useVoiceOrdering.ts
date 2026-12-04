import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BURGER_MENU,
  DEFAULT_GEMINI_VOICES,
  MULTILINGUAL_DEMOS,
  SIDES_MENU,
  TOPPING_LABELS,
  isSameBurgerConfig,
  type BurgerMenuId,
  type DecideResponse,
  type DemoLanguage,
  type JevDecisionTrace,
  type OrderItem,
  type SideId,
  type SideOrderItem,
  type ToppingId,
} from '../../shared/menu';

export type GeminiLiveModel =
  | 'gemini-2.5-flash-native-audio-preview-12-2025'
  | 'gemini-3.1-flash-live-preview';

export type RealtimeConnectionState = 'idle' | 'connecting' | 'connected';

let activeTtsAudio: HTMLAudioElement | null = null;

function stopActiveTts() {
  if (activeTtsAudio) {
    activeTtsAudio.pause();
    activeTtsAudio = null;
  }
  window.speechSynthesis?.cancel();
}

/** Fetch a Gemini TTS WAV clip as an Object URL (surfaces quota/API errors cleanly) */
async function fetchGeminiTtsUrl(
  text: string,
  lang: DemoLanguage,
  voiceName: string,
  geminiKey: string,
  ttsStyle?: string,
): Promise<{ url: string | null; error?: string }> {
  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (geminiKey.trim()) headers['X-Gemini-Api-Key'] = geminiKey.trim();

    const res = await fetch('/api/tts', {
      method: 'POST',
      headers,
      body: JSON.stringify({ text, voiceName, lang, ttsStyle }),
    });
    if (!res.ok) {
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      return { url: null, error: data.error || `Gemini TTS error (${res.status})` };
    }
    const blob = await res.blob();
    return { url: URL.createObjectURL(blob) };
  } catch (err) {
    return { url: null, error: (err as Error).message };
  }
}

/**
 * Play a prepared audio URL and return:
 * - `started`: resolves the exact millisecond audio playback begins (with durationMs)
 * - `ended`: resolves when playback finishes
 */
function playAudioSynced(url: string): {
  audio: HTMLAudioElement;
  started: Promise<number>;
  ended: Promise<void>;
} {
  const audio = new Audio(url);
  activeTtsAudio = audio;

  let resolveStart!: (durationMs: number) => void;
  let resolveEnd!: () => void;
  let startSettled = false;
  let endSettled = false;

  const started = new Promise<number>((r) => {
    resolveStart = r;
  });
  const ended = new Promise<void>((r) => {
    resolveEnd = r;
  });

  const finishStart = () => {
    if (!startSettled) {
      startSettled = true;
      const dur = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration * 1000 : 1800;
      resolveStart(dur);
    }
  };

  const finishEnd = () => {
    finishStart();
    if (!endSettled) {
      endSettled = true;
      URL.revokeObjectURL(url);
      if (activeTtsAudio === audio) activeTtsAudio = null;
      resolveEnd();
    }
  };

  audio.onplaying = finishStart;
  audio.onended = finishEnd;
  audio.onerror = finishEnd;
  audio.play().catch(finishEnd);

  return { audio, started, ended };
}

/** Speak a single preview clip using Google Gemini Lifelike TTS */
async function speakWithGeminiTts(
  text: string,
  lang: DemoLanguage,
  enabled: boolean,
  voiceName: string,
  geminiKey: string,
  ttsStyle?: string,
): Promise<string | undefined> {
  if (!enabled) return undefined;
  const { url, error } = await fetchGeminiTtsUrl(text, lang, voiceName, geminiKey, ttsStyle);
  if (url) {
    await playAudioSynced(url).ended;
    return undefined;
  }
  return error;
}

/** Downsample Float32 PCM from browser sampleRate to 16kHz Int16 PCM (Gemini Live native format) */
function downsampleToPcm16k(input: Float32Array, inputSampleRate: number): Int16Array {
  const targetRate = 16000;
  if (inputSampleRate === targetRate) {
    const out = new Int16Array(input.length);
    for (let i = 0; i < input.length; i++) {
      const s = Math.max(-1, Math.min(1, input[i]));
      out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
    }
    return out;
  }
  const ratio = inputSampleRate / targetRate;
  const outLength = Math.floor(input.length / ratio);
  const out = new Int16Array(outLength);
  for (let i = 0; i < outLength; i++) {
    const start = Math.floor(i * ratio);
    const end = Math.min(input.length, Math.floor((i + 1) * ratio));
    let sum = 0;
    for (let j = start; j < end; j++) sum += input[j];
    const avg = end > start ? sum / (end - start) : input[start] || 0;
    const s = Math.max(-1, Math.min(1, avg));
    out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  return out;
}

/** Subtle crisp Web Audio confirmation blip when an order updates */
function playSoftChime(kind: 'add' | 'update' | 'remove') {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    const now = ctx.currentTime;
    if (kind === 'add') {
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(680, now + 0.08);
    } else if (kind === 'remove') {
      osc.frequency.setValueAtTime(420, now);
      osc.frequency.exponentialRampToValueAtTime(280, now + 0.09);
    } else {
      osc.frequency.setValueAtTime(600, now);
      osc.frequency.exponentialRampToValueAtTime(740, now + 0.06);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.045, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.12);
    osc.onended = () => void ctx.close();
  } catch {
    // Ignore autoplay restrictions
  }
}

export function useVoiceOrdering(
  apiKey: string,
  geminiKey: string,
  sttModel: GeminiLiveModel,
  onNeedGeminiKey?: () => void,
) {
  const [order, setOrder] = useState<OrderItem[]>([]);
  const [sides, setSides] = useState<SideOrderItem[]>([]);
  const [orderFinished, setOrderFinished] = useState(false);
  const [orderNumber, setOrderNumber] = useState(() => Math.floor(40 + Math.random() * 55));
  const [lastFocusedId, setLastFocusedId] = useState<string | null>(null);
  const [committedText, setCommittedText] = useState('');
  const [interimText, setInterimText] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [connectionState, setConnectionState] = useState<RealtimeConnectionState>('idle');
  const [isSimulating, setIsSimulating] = useState(false);
  const [isEvaluating, setIsEvaluating] = useState(false);
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [mode, setMode] = useState<'jev' | 'local'>('local');
  const [model, setModel] = useState('local-calibrated-demo');
  const [hasEnvKey, setHasEnvKey] = useState(false);
  const [hasEnvGeminiKey, setHasEnvGeminiKey] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [activeDemoLang, setActiveDemoLang] = useState<DemoLanguage>('en-US');
  const [activeGloss, setActiveGloss] = useState<string | null>(null);
  const [previewingLang, setPreviewingLang] = useState<DemoLanguage | null>(null);
  const [selectedVoices, setSelectedVoices] = useState<Record<DemoLanguage, string>>(() => {
    try {
      const raw = localStorage.getItem('gemini_sim_voices');
      return raw
        ? { ...DEFAULT_GEMINI_VOICES, ...(JSON.parse(raw) as Partial<Record<DemoLanguage, string>>) }
        : { ...DEFAULT_GEMINI_VOICES };
    } catch {
      return { ...DEFAULT_GEMINI_VOICES };
    }
  });
  const [lastTrace, setLastTrace] = useState<JevDecisionTrace | null>(null);
  const [totalCalls, setTotalCalls] = useState(0);
  const [totalCostUsd, setTotalCostUsd] = useState(0);
  const [micLevel, setMicLevel] = useState(0);
  const [announcement, setAnnouncement] = useState('');

  const orderRef = useRef<OrderItem[]>([]);
  const sidesRef = useRef<SideOrderItem[]>([]);
  const lastFocusedRef = useRef<string | null>(null);
  const consumedCharsRef = useRef(0);
  const fullTranscriptRef = useRef('');
  const wsRef = useRef<WebSocket | null>(null);
  const isListeningRef = useRef(false);
  const soundEnabledRef = useRef(true);
  const debounceTimerRef = useRef<number | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const demoAbortRef = useRef(false);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    orderRef.current = order;
  }, [order]);

  useEffect(() => {
    sidesRef.current = sides;
  }, [sides]);

  useEffect(() => {
    lastFocusedRef.current = lastFocusedId;
  }, [lastFocusedId]);

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  // Check server health on mount
  useEffect(() => {
    fetch('/api/health')
      .then((r) => r.json())
      .then((data: { hasEnvKey?: boolean; hasGeminiKey?: boolean; model?: string }) => {
        if (data.hasEnvKey) {
          setHasEnvKey(true);
          setMode('jev');
          setModel(data.model || 'jev-latest');
        }
        if (data.hasGeminiKey) {
          setHasEnvGeminiKey(true);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (apiKey || hasEnvKey) {
      setMode('jev');
      setModel('jev-latest');
    } else {
      setMode('local');
      setModel('local-calibrated-demo');
    }
  }, [apiKey, hasEnvKey]);

  const selectedVoicesRef = useRef<Record<DemoLanguage, string>>(selectedVoices);

  useEffect(() => {
    selectedVoicesRef.current = selectedVoices;
  }, [selectedVoices]);

  const setVoiceForLang = useCallback((lang: DemoLanguage, voiceName: string) => {
    setSelectedVoices((prev) => {
      const next = { ...prev, [lang]: voiceName || DEFAULT_GEMINI_VOICES[lang] };
      try {
        localStorage.setItem('gemini_sim_voices', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const previewVoice = useCallback(
    async (lang: DemoLanguage, voiceName?: string) => {
      stopActiveTts();
      setVoiceError(null);
      setPreviewingLang(lang);
      const script = MULTILINGUAL_DEMOS[lang];
      const sample = script.clauses[0]?.text || 'Can I get a Classic Smash?';
      const chosen = voiceName || selectedVoicesRef.current[lang] || DEFAULT_GEMINI_VOICES[lang];
      const err = await speakWithGeminiTts(sample, lang, true, chosen, geminiKey, script.ttsStyle);
      if (err) setVoiceError(err);
      setPreviewingLang(null);
    },
    [geminiKey],
  );

  const clearFlashHighlightsLater = useCallback(() => {
    window.setTimeout(() => {
      setOrder((prev) =>
        prev.map((item) => (item.justUpdated ? { ...item, justUpdated: undefined } : item)),
      );
    }, 1800);
  }, []);

  const evaluateDelta = useCallback(
    async (transcript: string, delta: string, markConsumedOnSuccess: boolean) => {
      const cleanedDelta = delta.trim();
      if (cleanedDelta.length < 2) return;

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setIsEvaluating(true);
      const clientStart = performance.now();

      try {
        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
        };
        if (apiKey) {
          headers['X-TypeSafe-Api-Key'] = apiKey;
        }

        const res = await fetch('/api/decide', {
          method: 'POST',
          headers,
          signal: controller.signal,
          body: JSON.stringify({
            transcript,
            delta: cleanedDelta,
            order: orderRef.current,
            sides: sidesRef.current,
            lastFocusedId: lastFocusedRef.current,
          }),
        });

        if (!res.ok) return;
        const data = (await res.json()) as DecideResponse;
        const roundTripMs = Math.max(data.latencyMs, Math.round(performance.now() - clientStart));

        setLatencyMs(roundTripMs);
        setMode(data.mode);
        setModel(data.model);
        setLastTrace(data.trace);
        setTotalCalls((c) => c + 1);
        setTotalCostUsd((cost) => cost + data.estimatedCostUsd);

        if (data.changed) {
          const prevCount = orderRef.current.length + sidesRef.current.length;
          orderRef.current = data.order;
          sidesRef.current = data.sides ?? [];
          lastFocusedRef.current = data.lastFocusedId;
          setOrder(data.order);
          setSides(data.sides ?? []);
          setLastFocusedId(data.lastFocusedId);
          if (data.orderFinished) {
            setOrderFinished(true);
            setOrderNumber(Math.floor(40 + Math.random() * 55));
            // Stop live mic once customer finishes order
            if (isListeningRef.current) {
              isListeningRef.current = false;
              setIsListening(false);
              setConnectionState('idle');
              wsRef.current?.close();
              wsRef.current = null;
            }
          }
          if (markConsumedOnSuccess) {
            consumedCharsRef.current = transcript.length;
          }
          if (data.summary) {
            setAnnouncement(data.summary);
          }
          if (soundEnabledRef.current) {
            const nextCount = data.order.length + (data.sides?.length ?? 0);
            const chimeKind =
              nextCount > prevCount
                ? 'add'
                : nextCount < prevCount
                  ? 'remove'
                  : 'update';
            playSoftChime(chimeKind);
          }
          clearFlashHighlightsLater();
        }
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          console.error('[decide] error:', err);
        }
      } finally {
        if (abortRef.current === controller) {
          setIsEvaluating(false);
        }
      }
    },
    [apiKey, clearFlashHighlightsLater],
  );

  const scheduleEvaluation = useCallback(
    (fullText: string) => {
      if (debounceTimerRef.current) {
        window.clearTimeout(debounceTimerRef.current);
      }
      const delta = fullText.slice(consumedCharsRef.current).trim();
      if (delta.length < 2) return;

      debounceTimerRef.current = window.setTimeout(() => {
        void evaluateDelta(fullText, delta, true);
      }, 260);
    },
    [evaluateDelta],
  );

  const cleanupAudioPipeline = useCallback(() => {
    if (processorRef.current) {
      processorRef.current.disconnect();
      processorRef.current.onaudioprocess = null;
      processorRef.current = null;
    }
    mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
    mediaStreamRef.current = null;
    if (audioCtxRef.current) {
      void audioCtxRef.current.close();
      audioCtxRef.current = null;
    }
    setMicLevel(0);
  }, []);

  const stopListening = useCallback(() => {
    isListeningRef.current = false;
    setIsListening(false);
    setConnectionState('idle');
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
    cleanupAudioPipeline();
  }, [cleanupAudioPipeline]);

  /** Start Google Gemini Live API real-time audio transcription via /ws/transcribe */
  const startGeminiLive = useCallback(async () => {
    if (!geminiKey.trim() && !hasEnvGeminiKey) {
      setVoiceError('Add your Gemini API key in Settings to use Gemini Live voice.');
      onNeedGeminiKey?.();
      return;
    }

    setVoiceError(null);
    setConnectionState('connecting');
    demoAbortRef.current = true;
    setIsSimulating(false);
    stopActiveTts();

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      mediaStreamRef.current = stream;

      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const params = new URLSearchParams();
      params.set('model', sttModel);
      if (geminiKey.trim()) params.set('apiKey', geminiKey.trim());

      const ws = new WebSocket(`${proto}//${window.location.host}/ws/transcribe?${params.toString()}`);
      ws.binaryType = 'arraybuffer';
      wsRef.current = ws;

      let committed = fullTranscriptRef.current;
      let turnInterim = '';

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data as string) as {
            type: string;
            delta?: string;
            message?: string;
            code?: string;
          };

          if (msg.type === 'ready') {
            setConnectionState('connected');
          } else if (msg.type === 'delta' && msg.delta) {
            turnInterim += msg.delta;
            const combined = `${committed} ${turnInterim}`.trim();
            setCommittedText(committed);
            setInterimText(turnInterim.trim());
            scheduleEvaluation(combined);
          } else if (msg.type === 'turn_complete') {
            if (turnInterim.trim()) {
              committed = `${committed} ${turnInterim.trim()}`.trim();
              turnInterim = '';
              fullTranscriptRef.current = committed;
              setCommittedText(committed);
              setInterimText('');
              scheduleEvaluation(committed);
            }
          } else if (msg.type === 'error') {
            setVoiceError(msg.message || 'Gemini Live API error');
            if (msg.code === 'missing_key') {
              onNeedGeminiKey?.();
            }
            stopListening();
          }
        } catch {
          // Ignore malformed frame
        }
      };

      ws.onerror = () => {
        setVoiceError('WebSocket connection to /ws/transcribe failed.');
        stopListening();
      };

      ws.onclose = () => {
        if (isListeningRef.current) {
          stopListening();
        }
      };

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      audioCtxRef.current = ctx;

      if (ctx.state === 'suspended') {
        await ctx.resume();
      }

      const source = ctx.createMediaStreamSource(stream);
      const processor = ctx.createScriptProcessor(4096, 1, 1);
      processorRef.current = processor;

      const muteGain = ctx.createGain();
      muteGain.gain.value = 0;

      processor.onaudioprocess = (e) => {
        if (!isListeningRef.current) return;
        const input = e.inputBuffer.getChannelData(0);

        let sum = 0;
        for (let i = 0; i < input.length; i++) sum += input[i] * input[i];
        const rms = Math.sqrt(sum / input.length);
        setMicLevel(Math.min(1, rms * 6));

        if (ws.readyState === WebSocket.OPEN) {
          const pcm16k = downsampleToPcm16k(input, ctx.sampleRate);
          ws.send(pcm16k.buffer);
        }
      };

      source.connect(processor);
      processor.connect(muteGain);
      muteGain.connect(ctx.destination);

      isListeningRef.current = true;
      setIsListening(true);
    } catch (err) {
      const name = (err as Error).name;
      if (name === 'NotAllowedError') {
        setVoiceError('Microphone access was denied. Allow mic permission in your browser settings.');
      } else {
        setVoiceError(`Mic failed: ${(err as Error).message}`);
      }
      stopListening();
    }
  }, [geminiKey, hasEnvGeminiKey, onNeedGeminiKey, scheduleEvaluation, stopListening, sttModel]);

  const toggleListening = useCallback(() => {
    if (isListeningRef.current) {
      stopListening();
    } else {
      void startGeminiLive();
    }
  }, [startGeminiLive, stopListening]);

  const submitManualPhrase = useCallback(
    (phrase: string) => {
      setVoiceError(null);
      const nextFull = `${fullTranscriptRef.current} ${phrase}`.trim();
      fullTranscriptRef.current = nextFull;
      setCommittedText(nextFull);
      setInterimText('');
      void evaluateDelta(nextFull, phrase, true);
    },
    [evaluateDelta],
  );

  // Spoken (Google Gemini Lifelike TTS) + streaming word-by-word multilingual demo
  const playDemoScript = useCallback(
    async (lang: DemoLanguage = activeDemoLang) => {
      if (isListeningRef.current) stopListening();
      setVoiceError(null);
      setActiveDemoLang(lang);
      setActiveGloss(null);
      demoAbortRef.current = false;
      setIsSimulating(true);
      stopActiveTts();

      orderRef.current = [];
      sidesRef.current = [];
      lastFocusedRef.current = null;
      consumedCharsRef.current = 0;
      fullTranscriptRef.current = '';
      setOrder([]);
      setSides([]);
      setOrderFinished(false);
      setLastFocusedId(null);
      setCommittedText('');
      setInterimText('');

      const script = MULTILINGUAL_DEMOS[lang];
      const voiceName = selectedVoicesRef.current[lang] || DEFAULT_GEMINI_VOICES[lang];

      // Generate the ENTIRE order in ONE single Gemini TTS call (1x quota, 100% consistent voice, cached to disk!)
      const fullSpokenText = script.clauses.map((c) => c.text).join('. ');
      let speechEnded: Promise<void> = Promise.resolve();
      let playingAudio: HTMLAudioElement | null = null;
      let totalDurationMs = script.clauses.reduce(
        (acc, c) => acc + c.text.split(' ').length * 320 + 450,
        0,
      );

      if (soundEnabledRef.current) {
        const { url, error } = await fetchGeminiTtsUrl(
          fullSpokenText,
          lang,
          voiceName,
          geminiKey,
          script.ttsStyle,
        );
        if (demoAbortRef.current) {
          if (url) URL.revokeObjectURL(url);
          setIsSimulating(false);
          return;
        }
        if (url) {
          const playback = playAudioSynced(url);
          playingAudio = playback.audio;
          totalDurationMs = await playback.started;
          speechEnded = playback.ended;
        } else if (error) {
          setVoiceError(error);
        }
      }

      // Compute character + punctuation-weighted timeline so words & Jev decisions never run ahead of audio.currentTime
      const clauseWeights = script.clauses.map((c, idx) => {
        const words = c.text.split(' ');
        const wordWeights = words.map((word) => {
          const base = Math.max(3, word.length);
          const commaPause = word.endsWith(',') ? 4 : 0;
          return base + commaPause;
        });
        const sentencePause = idx < script.clauses.length - 1 ? 11 : 2;
        return { clause: c, words, wordWeights, sentencePause };
      });

      const totalWeight = clauseWeights.reduce(
        (sum, cw) => sum + cw.wordWeights.reduce((a, b) => a + b, 0) + cw.sentencePause,
        0,
      );

      const waitUntilAudioMs = async (targetMs: number) => {
        if (!playingAudio) {
          await new Promise((r) => setTimeout(r, 240));
          return;
        }
        while (!demoAbortRef.current && !playingAudio.ended && !playingAudio.paused) {
          const currentMs = playingAudio.currentTime * 1000;
          if (currentMs >= targetMs) break;
          await new Promise((r) => setTimeout(r, Math.min(45, Math.max(15, targetMs - currentMs))));
        }
      };

      // Serialize Jev evaluations during simulation so in-flight requests are NEVER aborted
      // and consumedCharsRef always advances cleanly before the next evaluation fires.
      let evalChain = Promise.resolve();
      const enqueueEval = (combined: string) => {
        evalChain = evalChain.then(async () => {
          if (demoAbortRef.current) return;
          const delta = combined.slice(consumedCharsRef.current).trim();
          if (delta.length < 2) return;
          await evaluateDelta(combined, delta, true);
        });
      };

      let elapsedWeight = 0;
      let committed = '';

      for (const cw of clauseWeights) {
        if (demoAbortRef.current) break;
        setActiveGloss(cw.clause.gloss ?? null);

        let partial = '';
        for (let w = 0; w < cw.words.length; w++) {
          if (demoAbortRef.current) break;
          elapsedWeight += cw.wordWeights[w];
          const targetMs = (elapsedWeight / totalWeight) * totalDurationMs;
          await waitUntilAudioMs(targetMs);
          if (demoAbortRef.current) break;

          partial = partial ? `${partial} ${cw.words[w]}` : cw.words[w];
          setCommittedText(committed);
          setInterimText(partial);

          // Fire once at the end of each clause (clean, zero duplicate adds, zero dropped modifiers)
          if (w === cw.words.length - 1) {
            const combined = `${committed} ${partial}`.trim();
            enqueueEval(combined);
          }
        }

        elapsedWeight += cw.sentencePause;
        committed = `${committed} ${cw.clause.text}`.trim();
        fullTranscriptRef.current = committed;
        setCommittedText(committed);
        setInterimText('');
      }

      await Promise.all([speechEnded, evalChain]);
      setIsSimulating(false);
    },
    [activeDemoLang, evaluateDelta, geminiKey, stopListening],
  );

  const stopDemoScript = useCallback(() => {
    demoAbortRef.current = true;
    setIsSimulating(false);
    setActiveGloss(null);
    stopActiveTts();
  }, []);

  const addMenuBurger = useCallback(
    (menuId: BurgerMenuId) => {
      const defaults = BURGER_MENU[menuId].defaults;
      const now = Date.now();
      const candidate: OrderItem = {
        id: `${menuId}-${now}-${Math.random().toString(36).slice(2, 6)}`,
        menuId,
        quantity: 1,
        patties: defaults.patties,
        cheese: defaults.cheese,
        heat: defaults.heat,
        bun: defaults.bun,
        toppings: [...defaults.toppings],
        justUpdated: { added: now },
      };
      let focused = candidate.id;
      setOrder((prev) => {
        const existing = prev.find((item) => isSameBurgerConfig(item, candidate));
        if (existing) {
          focused = existing.id;
          return prev.map((item) =>
            item.id === existing.id
              ? { ...item, quantity: (item.quantity || 1) + 1, justUpdated: { added: now } }
              : item,
          );
        }
        return [...prev, candidate];
      });
      setLastFocusedId(focused);
      setAnnouncement(`Added ${BURGER_MENU[menuId].name}`);
      if (soundEnabledRef.current) playSoftChime('add');
      clearFlashHighlightsLater();
    },
    [clearFlashHighlightsLater],
  );

  const incrementBurger = useCallback(
    (id: string) => {
      const now = Date.now();
      setOrder((prev) =>
        prev.map((item) =>
          item.id === id
            ? { ...item, quantity: (item.quantity || 1) + 1, justUpdated: { added: now } }
            : item,
        ),
      );
      setLastFocusedId(id);
      if (soundEnabledRef.current) playSoftChime('add');
      clearFlashHighlightsLater();
    },
    [clearFlashHighlightsLater],
  );

  const decrementBurger = useCallback((id: string) => {
    setOrder((prev) =>
      prev
        .map((item) =>
          item.id === id ? { ...item, quantity: (item.quantity || 1) - 1 } : item,
        )
        .filter((item) => (item.quantity || 1) > 0),
    );
    if (soundEnabledRef.current) playSoftChime('remove');
  }, []);

  const updateOrderItem = useCallback(
    (
      id: string,
      patch: Partial<Pick<OrderItem, 'patties' | 'cheese' | 'heat' | 'bun'>>,
    ) => {
      const now = Date.now();
      const flash: NonNullable<OrderItem['justUpdated']> = {};
      if (patch.patties) flash.patties = now;
      if (patch.cheese) flash.cheese = now;
      if (patch.heat) flash.heat = now;
      if (patch.bun) flash.bun = now;

      setOrder((prev) =>
        prev.map((item) =>
          item.id === id ? { ...item, ...patch, justUpdated: flash } : item,
        ),
      );
      setLastFocusedId(id);
      if (soundEnabledRef.current) playSoftChime('update');
      clearFlashHighlightsLater();
    },
    [clearFlashHighlightsLater],
  );

  const toggleTopping = useCallback(
    (id: string, topping: ToppingId) => {
      const now = Date.now();
      setOrder((prev) =>
        prev.map((item) => {
          if (item.id !== id) return item;
          const exists = item.toppings.includes(topping);
          const nextToppings = exists
            ? item.toppings.filter((t) => t !== topping)
            : [...item.toppings, topping];
          setAnnouncement(
            `${exists ? 'Removed' : 'Added'} ${TOPPING_LABELS[topping]} on ${BURGER_MENU[item.menuId].name}`,
          );
          return {
            ...item,
            toppings: nextToppings,
            justUpdated: { [`topping:${topping}`]: now },
          };
        }),
      );
      setLastFocusedId(id);
      if (soundEnabledRef.current) playSoftChime('update');
      clearFlashHighlightsLater();
    },
    [clearFlashHighlightsLater],
  );

  const removeOrderItem = useCallback((id: string) => {
    setOrder((prev) => prev.filter((item) => item.id !== id));
    if (soundEnabledRef.current) playSoftChime('remove');
  }, []);

  const addSide = useCallback((sideId: SideId) => {
    const now = Date.now();
    setOrderFinished(false);
    setSides((prev) => {
      const existing = prev.find((s) => s.id === sideId);
      if (existing) {
        return prev.map((s) =>
          s.id === sideId ? { ...s, quantity: s.quantity + 1, justUpdated: now } : s,
        );
      }
      return [...prev, { id: sideId, quantity: 1, justUpdated: now }];
    });
    setAnnouncement(`Added ${SIDES_MENU[sideId].name}`);
    if (soundEnabledRef.current) playSoftChime('add');
  }, []);

  const decrementSide = useCallback((sideId: SideId) => {
    setSides((prev) =>
      prev
        .map((s) => (s.id === sideId ? { ...s, quantity: s.quantity - 1 } : s))
        .filter((s) => s.quantity > 0),
    );
    if (soundEnabledRef.current) playSoftChime('remove');
  }, []);

  const removeSideItem = useCallback((sideId: SideId) => {
    setSides((prev) => prev.filter((s) => s.id !== sideId));
    if (soundEnabledRef.current) playSoftChime('remove');
  }, []);

  const finishOrder = useCallback(() => {
    if (orderRef.current.length === 0 && sidesRef.current.length === 0) return;
    if (isListeningRef.current) stopListening();
    setOrderFinished(true);
    setOrderNumber(Math.floor(40 + Math.random() * 55));
    setAnnouncement('Order confirmed!');
    if (soundEnabledRef.current) playSoftChime('add');
  }, [stopListening]);

  const clearOrder = useCallback(() => {
    demoAbortRef.current = true;
    setIsSimulating(false);
    setActiveGloss(null);
    stopActiveTts();
    orderRef.current = [];
    sidesRef.current = [];
    lastFocusedRef.current = null;
    consumedCharsRef.current = 0;
    fullTranscriptRef.current = '';
    setOrder([]);
    setSides([]);
    setOrderFinished(false);
    setLastFocusedId(null);
    setCommittedText('');
    setInterimText('');
    setAnnouncement('Order cleared');
  }, []);

  useEffect(() => {
    return () => {
      demoAbortRef.current = true;
      stopActiveTts();
      wsRef.current?.close();
      cleanupAudioPipeline();
    };
  }, [cleanupAudioPipeline]);

  return {
    order,
    sides,
    orderFinished,
    orderNumber,
    lastFocusedId,
    committedText,
    interimText,
    isListening,
    connectionState,
    isSimulating,
    isEvaluating,
    latencyMs,
    mode,
    model,
    hasEnvKey,
    hasEnvGeminiKey,
    voiceError,
    soundEnabled,
    setSoundEnabled,
    activeDemoLang,
    setActiveDemoLang,
    activeGloss,
    previewingLang,
    selectedVoices,
    setVoiceForLang,
    previewVoice,
    lastTrace,
    totalCalls,
    totalCostUsd,
    micLevel,
    announcement,
    toggleListening,
    submitManualPhrase,
    playDemoScript,
    stopDemoScript,
    addMenuBurger,
    incrementBurger,
    decrementBurger,
    updateOrderItem,
    toggleTopping,
    removeOrderItem,
    addSide,
    decrementSide,
    removeSideItem,
    finishOrder,
    clearOrder,
  };
}
