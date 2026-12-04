import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Coffee,
  Heart,
  Keyboard,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  CAFE_DEMO_ORDER,
  CAFE_DIALOGUES,
  CAFE_MENU,
  CAFE_MENU_LIST,
  CAFFEINE_LABELS,
  MILK_LABELS,
  SUGAR_LABELS,
  TEMP_LABELS,
  TIP_OPTIONS,
  getCafeItemPrice,
  type CafeDecideResponse,
  type CafeDemoId,
  type CafeDrinkId,
  type CafeOrderItem,
  type CafeStage,
  type TipPercent,
} from '../../shared/cafeMenu';
import type { JevDecisionTrace } from '../../shared/menu';
import { CafeDrinkCard } from '../components/CafeDrinkCard';
import { SettingsModal } from '../components/SettingsModal';
import type { GeminiLiveModel, RealtimeConnectionState } from '../hooks/useVoiceOrdering';

interface CafeKioskProps {
  onNavigate: (path: '/' | '/cafe' | '/mexican') => void;
}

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

export function CafeKiosk({ onNavigate }: CafeKioskProps) {
  const [apiKey, setApiKey] = useState(() => localStorage.getItem('typesafe_api_key') ?? '');
  const [geminiKey, setGeminiKey] = useState(() => localStorage.getItem('gemini_api_key') ?? '');
  const [sttModel, setSttModel] = useState<GeminiLiveModel>(
    () =>
      (localStorage.getItem('gemini_live_model') as GeminiLiveModel) ||
      'gemini-2.5-flash-native-audio-preview-12-2025',
  );
  const [settingsOpen, setSettingsOpen] = useState(false);

  const [order, setOrder] = useState<CafeOrderItem[]>([]);
  const [stage, setStage] = useState<CafeStage>('ordering');
  const [tipPercent, setTipPercent] = useState<TipPercent | null>(null);
  const [orderNumber, setOrderNumber] = useState(() => Math.floor(12 + Math.random() * 80));
  const [lastFocusedId, setLastFocusedId] = useState<string | null>(null);

  const [baristaLine, setBaristaLine] = useState(
    'Welcome to Jevtore Café! What can I make for you today?',
  );
  const [activeSpeaker, setActiveSpeaker] = useState<'seller' | 'buyer' | null>(null);
  const [committedText, setCommittedText] = useState('');
  const [interimText, setInterimText] = useState('');
  const [activeGloss, setActiveGloss] = useState<string | null>(null);
  const [activeDemo, setActiveDemo] = useState<CafeDemoId>('en-US');

  const [isListening, setIsListening] = useState(false);
  const [connectionState, setConnectionState] = useState<RealtimeConnectionState>('idle');
  const [isSimulating, setIsSimulating] = useState(false);
  const [isEvaluating, setIsEvaluating] = useState(false);
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [micLevel, setMicLevel] = useState(0);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [typingMode, setTypingMode] = useState(false);
  const [draft, setDraft] = useState('');

  const [mode, setMode] = useState<'jev' | 'local'>(() => (apiKey ? 'jev' : 'local'));
  const [model, setModel] = useState(() => (apiKey ? 'jev-latest' : 'local-calibrated-demo'));
  const [lastTrace, setLastTrace] = useState<JevDecisionTrace | null>(null);
  const [totalCalls, setTotalCalls] = useState(0);
  const [totalCostUsd, setTotalCostUsd] = useState(0);

  const orderRef = useRef<CafeOrderItem[]>([]);
  const stageRef = useRef<CafeStage>('ordering');
  const tipRef = useRef<TipPercent | null>(null);
  const lastFocusedRef = useRef<string | null>(null);
  const consumedCharsRef = useRef(0);
  const fullTranscriptRef = useRef('');
  const soundEnabledRef = useRef(true);
  const demoAbortRef = useRef(false);
  const activeAudioRef = useRef<HTMLAudioElement | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const isListeningRef = useRef(false);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const debounceRef = useRef<number | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    orderRef.current = order;
  }, [order]);
  useEffect(() => {
    stageRef.current = stage;
  }, [stage]);
  useEffect(() => {
    tipRef.current = tipPercent;
  }, [tipPercent]);
  useEffect(() => {
    lastFocusedRef.current = lastFocusedId;
  }, [lastFocusedId]);
  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);
  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollLeft = scrollRef.current.scrollWidth;
  }, [committedText, interimText]);

  const stopAudio = useCallback(() => {
    if (activeAudioRef.current) {
      activeAudioRef.current.pause();
      activeAudioRef.current = null;
    }
  }, []);

  const fetchTtsUrl = useCallback(
    async (text: string, voiceName: string, lang: string, ttsStyle?: string): Promise<string | null> => {
      if (!soundEnabledRef.current) return null;
      try {
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (geminiKey.trim()) headers['X-Gemini-Api-Key'] = geminiKey.trim();
        const res = await fetch('/api/tts', {
          method: 'POST',
          headers,
          body: JSON.stringify({ text, voiceName, lang, ttsStyle }),
        });
        if (!res.ok) return null;
        const blob = await res.blob();
        return URL.createObjectURL(blob);
      } catch {
        return null;
      }
    },
    [geminiKey],
  );

  const playUrlSynced = useCallback(
    (url: string): { audio: HTMLAudioElement; started: Promise<number>; ended: Promise<void> } => {
      const audio = new Audio(url);
      activeAudioRef.current = audio;

      let resolveStart!: (durMs: number) => void;
      let resolveEnd!: () => void;
      let startDone = false;
      let endDone = false;

      const started = new Promise<number>((r) => {
        resolveStart = r;
      });
      const ended = new Promise<void>((r) => {
        resolveEnd = r;
      });

      const finishStart = () => {
        if (!startDone) {
          startDone = true;
          const dur =
            Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration * 1000 : 1600;
          resolveStart(dur);
        }
      };

      const finishEnd = () => {
        finishStart();
        if (!endDone) {
          endDone = true;
          URL.revokeObjectURL(url);
          if (activeAudioRef.current === audio) activeAudioRef.current = null;
          resolveEnd();
        }
      };

      audio.onplaying = finishStart;
      audio.onended = finishEnd;
      audio.onerror = finishEnd;
      audio.play().catch(finishEnd);
      return { audio, started, ended };
    },
    [],
  );

  const playUrl = useCallback(
    (url: string): Promise<void> => playUrlSynced(url).ended,
    [playUrlSynced],
  );

  const speakBarista = useCallback(
    async (text: string) => {
      setBaristaLine(text);
      if (!soundEnabledRef.current) return;
      setActiveSpeaker('seller');
      const url = await fetchTtsUrl(
        text,
        'Aoede',
        'en-US',
        'Speak warmly like a friendly specialty coffee shop barista',
      );
      if (url) await playUrl(url);
      setActiveSpeaker(null);
    },
    [fetchTtsUrl, playUrl],
  );

  const evaluateDelta = useCallback(
    async (transcript: string, delta: string, speakReply: boolean) => {
      const cleaned = delta.trim();
      if (cleaned.length < 2) return;
      setIsEvaluating(true);
      const t0 = performance.now();
      try {
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (apiKey.trim()) headers['X-TypeSafe-Api-Key'] = apiKey.trim();
        const res = await fetch('/api/cafe/decide', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            transcript,
            delta: cleaned,
            order: orderRef.current,
            stage: stageRef.current,
            tipPercent: tipRef.current,
            lastFocusedId: lastFocusedRef.current,
          }),
        });
        if (!res.ok) return;
        const data = (await res.json()) as CafeDecideResponse;
        setLatencyMs(Math.max(data.latencyMs, Math.round(performance.now() - t0)));
        setMode(data.mode);
        setModel(data.model);
        setLastTrace(data.trace);
        setTotalCalls((c) => c + 1);
        setTotalCostUsd((c) => c + data.estimatedCostUsd);

        if (data.changed) {
          orderRef.current = data.order;
          stageRef.current = data.stage;
          tipRef.current = data.tipPercent;
          lastFocusedRef.current = data.lastFocusedId;
          setOrder(data.order);
          setStage(data.stage);
          setTipPercent(data.tipPercent);
          setLastFocusedId(data.lastFocusedId);
          consumedCharsRef.current = transcript.length;
          if (data.stage === 'confirmed') {
            setOrderNumber(Math.floor(12 + Math.random() * 80));
          }
          if (data.baristaReply) {
            if (speakReply) {
              void speakBarista(data.baristaReply);
            } else {
              setBaristaLine(data.baristaReply);
            }
          }
          window.setTimeout(() => {
            setOrder((prev) => prev.map((i) => (i.justUpdated ? { ...i, justUpdated: undefined } : i)));
          }, 1600);
        }
      } finally {
        setIsEvaluating(false);
      }
    },
    [apiKey, speakBarista],
  );

  const cleanupMic = useCallback(() => {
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
    wsRef.current?.close();
    wsRef.current = null;
    cleanupMic();
  }, [cleanupMic]);

  const startListening = useCallback(async () => {
    if (!geminiKey.trim()) {
      setVoiceError('Add your Gemini API key in Settings to speak live.');
      setSettingsOpen(true);
      return;
    }
    setVoiceError(null);
    demoAbortRef.current = true;
    setIsSimulating(false);
    stopAudio();
    setConnectionState('connecting');

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      mediaStreamRef.current = stream;

      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const params = new URLSearchParams({ model: sttModel, kiosk: 'cafe', apiKey: geminiKey.trim() });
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
          };
          if (msg.type === 'ready') {
            setConnectionState('connected');
          } else if (msg.type === 'delta' && msg.delta) {
            setActiveSpeaker('buyer');
            turnInterim += msg.delta;
            const combined = `${committed} ${turnInterim}`.trim();
            setCommittedText(committed);
            setInterimText(turnInterim.trim());
            if (debounceRef.current) window.clearTimeout(debounceRef.current);
            debounceRef.current = window.setTimeout(() => {
              const delta = combined.slice(consumedCharsRef.current).trim();
              if (delta.length >= 2) void evaluateDelta(combined, delta, true);
            }, 180);
          } else if (msg.type === 'turn_complete') {
            if (turnInterim.trim()) {
              committed = `${committed} ${turnInterim.trim()}`.trim();
              turnInterim = '';
              fullTranscriptRef.current = committed;
              setCommittedText(committed);
              setInterimText('');
              const delta = committed.slice(consumedCharsRef.current).trim();
              if (delta.length >= 2) void evaluateDelta(committed, delta, true);
            }
          } else if (msg.type === 'error') {
            setVoiceError(msg.message || 'Gemini Live error');
            stopListening();
          }
        } catch {
          // ignore
        }
      };

      ws.onerror = () => {
        setVoiceError('WebSocket connection failed.');
        stopListening();
      };
      ws.onclose = () => {
        if (isListeningRef.current) stopListening();
      };

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      audioCtxRef.current = ctx;
      if (ctx.state === 'suspended') await ctx.resume();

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
        setMicLevel(Math.min(1, Math.sqrt(sum / input.length) * 6));
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(downsampleToPcm16k(input, ctx.sampleRate).buffer);
        }
      };

      source.connect(processor);
      processor.connect(muteGain);
      muteGain.connect(ctx.destination);
      isListeningRef.current = true;
      setIsListening(true);
    } catch (err) {
      setVoiceError(`Mic failed: ${(err as Error).message}`);
      stopListening();
    }
  }, [evaluateDelta, geminiKey, stopAudio, stopListening, sttModel]);

  // Two-voice Buyer <-> Seller (Barista) simulated conversation
  const playDialogue = useCallback(
    async (demoId: CafeDemoId) => {
      if (isListeningRef.current) stopListening();
      stopAudio();
      demoAbortRef.current = false;
      setVoiceError(null);
      setActiveDemo(demoId);
      setIsSimulating(true);

      orderRef.current = [];
      stageRef.current = 'ordering';
      tipRef.current = null;
      lastFocusedRef.current = null;
      consumedCharsRef.current = 0;
      fullTranscriptRef.current = '';
      setOrder([]);
      setStage('ordering');
      setTipPercent(null);
      setCommittedText('');
      setInterimText('');
      setActiveGloss(null);

      const script = CAFE_DIALOGUES[demoId];
      let buyerCommitted = '';

      // Prefetch all turns upfront in parallel so there is ZERO network delay between speakers
      const audioPromises = script.turns.map((t) => {
        const voice = t.speaker === 'seller' ? script.sellerVoice : script.buyerVoice;
        const style = t.speaker === 'seller' ? script.sellerStyle : script.buyerStyle;
        const lang = t.speaker === 'seller' ? 'en-US' : script.id;
        return fetchTtsUrl(t.text, voice, lang, style);
      });

      for (let i = 0; i < script.turns.length; i++) {
        if (demoAbortRef.current) break;
        const turn = script.turns[i];
        const url = await audioPromises[i];
        if (demoAbortRef.current) {
          if (url) URL.revokeObjectURL(url);
          break;
        }

        setActiveSpeaker(turn.speaker);
        setActiveGloss(turn.gloss ?? null);

        if (turn.speaker === 'seller') {
          setBaristaLine(turn.text);
          if (url) {
            await playUrl(url);
          } else {
            await new Promise((r) => setTimeout(r, 1400));
          }
        } else {
          // Buyer turn: sync words directly to audio.currentTime, fire Jev right as turn completes
          let audioEl: HTMLAudioElement | null = null;
          let durationMs = turn.text.split(' ').length * 220;
          let endedPromise: Promise<void> = Promise.resolve();

          if (url) {
            const playback = playUrlSynced(url);
            audioEl = playback.audio;
            durationMs = await playback.started;
            endedPromise = playback.ended;
          }

          const words = turn.text.split(' ');
          const weights = words.map((w) => Math.max(3, w.length));
          const totalW = weights.reduce((a, b) => a + b, 0);
          let accW = 0;
          let partial = '';

          for (let w = 0; w < words.length; w++) {
            if (demoAbortRef.current) break;
            accW += weights[w];
            const targetMs = (accW / totalW) * durationMs * 0.9;
            if (audioEl) {
              while (!demoAbortRef.current && !audioEl.ended && !audioEl.paused) {
                const curMs = audioEl.currentTime * 1000;
                if (curMs >= targetMs) break;
                await new Promise((r) => setTimeout(r, Math.min(40, Math.max(15, targetMs - curMs))));
              }
            } else {
              await new Promise((r) => setTimeout(r, 180));
            }
            if (demoAbortRef.current) break;
            partial = partial ? `${partial} ${words[w]}` : words[w];
            setCommittedText(buyerCommitted);
            setInterimText(partial);
          }

          buyerCommitted = `${buyerCommitted} ${turn.text}`.trim();
          fullTranscriptRef.current = buyerCommitted;
          setCommittedText(buyerCommitted);
          setInterimText('');

          // Run Jev in parallel with the tail of the audio so the Barista responds with zero lag
          await Promise.all([evaluateDelta(buyerCommitted, turn.text, false), endedPromise]);
        }

        if (!demoAbortRef.current) {
          await new Promise((r) => setTimeout(r, 110));
        }
      }

      // Clean up any unplayed prefetched URLs if aborted early
      if (demoAbortRef.current) {
        for (const p of audioPromises) {
          void p.then((u) => {
            if (u) URL.revokeObjectURL(u);
          });
        }
      }

      setActiveSpeaker(null);
      setIsSimulating(false);
    },
    [evaluateDelta, fetchTtsUrl, playUrl, playUrlSynced, stopAudio, stopListening],
  );

  const stopDialogue = useCallback(() => {
    demoAbortRef.current = true;
    stopAudio();
    setIsSimulating(false);
    setActiveSpeaker(null);
  }, [stopAudio]);

  const addDrink = (drinkId: CafeDrinkId) => {
    const d = CAFE_MENU[drinkId].defaults;
    const now = Date.now();
    const item: CafeOrderItem = {
      id: `${drinkId}-${now}-${Math.random().toString(36).slice(2, 6)}`,
      drinkId,
      ...d,
      justUpdated: { added: now },
    };
    setOrder((prev) => [...prev, item]);
    setLastFocusedId(item.id);
    setStage('ordering');
    setBaristaLine(`Added ${CAFE_MENU[drinkId].name}! Anything else?`);
  };

  const updateDrink = (
    id: string,
    patch: Partial<Pick<CafeOrderItem, 'temp' | 'milk' | 'sugar' | 'caffeine'>>,
  ) => {
    const now = Date.now();
    const flash: NonNullable<CafeOrderItem['justUpdated']> = {};
    if (patch.temp) flash.temp = now;
    if (patch.milk) flash.milk = now;
    if (patch.sugar) flash.sugar = now;
    if (patch.caffeine) flash.caffeine = now;
    setOrder((prev) => prev.map((i) => (i.id === id ? { ...i, ...patch, justUpdated: flash } : i)));
    setLastFocusedId(id);
  };

  const removeDrink = (id: string) => {
    setOrder((prev) => prev.filter((i) => i.id !== id));
  };

  const promptForTip = () => {
    if (order.length === 0) return;
    setStage('tip');
    void speakBarista(
      'Awesome! Before I send that to the bar, would you like to leave a tip today—10%, 15%, 20%, or no tip?',
    );
  };

  const selectTip = (pct: TipPercent) => {
    setTipPercent(pct);
    setStage('confirmed');
    setOrderNumber(Math.floor(12 + Math.random() * 80));
    if (isListeningRef.current) stopListening();
    void speakBarista(
      pct === 0
        ? 'All set! Your drinks are coming right up.'
        : `Thank you so much for the ${pct}% tip! Your drinks are coming right up.`,
    );
  };

  const resetOrder = () => {
    stopDialogue();
    orderRef.current = [];
    stageRef.current = 'ordering';
    tipRef.current = null;
    consumedCharsRef.current = 0;
    fullTranscriptRef.current = '';
    setOrder([]);
    setStage('ordering');
    setTipPercent(null);
    setCommittedText('');
    setInterimText('');
    setActiveGloss(null);
    setBaristaLine('Welcome to Jevtore Café! What can I make for you today?');
  };

  useEffect(() => {
    return () => {
      demoAbortRef.current = true;
      stopAudio();
      wsRef.current?.close();
      cleanupMic();
    };
  }, [cleanupMic, stopAudio]);

  const subtotal = order.reduce((sum, i) => sum + getCafeItemPrice(i), 0);
  const tipAmount = tipPercent ? subtotal * (tipPercent / 100) : 0;
  const grandTotal = subtotal + tipAmount;
  const barMultipliers = [0.55, 0.9, 1.0, 0.85, 0.5];
  const active = isListening || isSimulating;
  const baseEnergy = isSimulating ? 0.55 : isListening ? Math.max(0.22, micLevel) : 0.14;

  return (
    <div className="flex min-h-screen flex-col bg-[#11221c] text-[#f5f2ea]">
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-3 px-6 pt-5 pb-2 sm:px-8">
        <div className="flex items-center gap-3">
          <span className="font-display flex items-center gap-2 text-lg font-semibold tracking-tight text-[#f5f2ea]">
            <Coffee className="h-4 w-4 text-[#7dd3a8]" aria-hidden="true" />
            Jevtore Café
          </span>
          {/* Route switcher between Burgers (/) and Café (/cafe) */}
          <nav
            aria-label="Kiosk demos"
            className="flex items-center rounded-full border border-emerald-200/12 bg-black/20 p-0.5 text-[11px]"
          >
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="cursor-pointer rounded-full px-2.5 py-0.5 text-[#f5f2ea]/55 transition-colors hover:text-[#f5f2ea]"
            >
              Burgers
            </button>
            <span className="rounded-full bg-[#7dd3a8]/20 px-2.5 py-0.5 font-medium text-[#7dd3a8]">
              Café
            </span>
            <button
              type="button"
              onClick={() => onNavigate('/mexican')}
              className="cursor-pointer rounded-full px-2.5 py-0.5 text-[#f5f2ea]/55 transition-colors hover:text-[#f5f2ea]"
            >
              Cantina
            </button>
          </nav>
        </div>

        {/* Right controls */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSoundEnabled((v) => !v)}
            aria-label={soundEnabled ? 'Mute voices' : 'Unmute voices'}
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-emerald-200/12 bg-white/[0.04] text-[#f5f2ea]/75 hover:bg-white/[0.08]"
          >
            {soundEnabled ? (
              <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <VolumeX className="h-3.5 w-3.5 text-[#f5f2ea]/40" aria-hidden="true" />
            )}
          </button>

          {/* Two-way Buyer <-> Barista Dialogue Simulator */}
          <div
            className="flex items-center rounded-full border border-emerald-200/12 bg-black/20 p-0.5"
            role="group"
            aria-label="Simulate buyer and barista conversation"
          >
            {CAFE_DEMO_ORDER.map((id) => {
              const meta = CAFE_DIALOGUES[id];
              const playingThis = isSimulating && activeDemo === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => (playingThis ? stopDialogue() : void playDialogue(id))}
                  className={`flex h-7 cursor-pointer items-center gap-1 rounded-full px-2.5 text-[11.5px] font-medium transition-colors ${
                    playingThis
                      ? 'bg-[#7dd3a8]/22 text-[#7dd3a8]'
                      : 'text-[#f5f2ea]/70 hover:bg-white/[0.06] hover:text-[#f5f2ea]'
                  }`}
                >
                  {playingThis ? (
                    <Square className="h-2.5 w-2.5 fill-current" aria-hidden="true" />
                  ) : (
                    <Play className="h-2.5 w-2.5 fill-current opacity-60" aria-hidden="true" />
                  )}
                  <span aria-hidden="true">{meta.flag}</span>
                  <span>{meta.label}</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="flex h-8 cursor-pointer items-center gap-2 rounded-full border border-emerald-200/12 bg-white/[0.04] px-3.5 text-xs font-medium text-[#f5f2ea]/85 hover:bg-white/[0.08]"
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                mode === 'jev' ? 'bg-[#7dd3a8]' : 'bg-[#e8c47a]'
              }`}
            />
            <span>{mode === 'jev' ? 'Jev Live' : 'Local Demo'}</span>
            <SlidersHorizontal className="h-3 w-3 opacity-50" aria-hidden="true" />
          </button>

          {order.length > 0 && (
            <button
              type="button"
              onClick={resetOrder}
              className="flex h-8 cursor-pointer items-center gap-1.5 rounded-full border border-emerald-200/12 bg-white/[0.03] px-3 text-xs text-[#f5f2ea]/65 hover:text-[#f5f2ea]"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              Clear
            </button>
          )}
        </div>
      </header>

      {/* Barista Speech Bubble (Two-way Buyer ↔ Seller Conversation) */}
      <div className="mx-auto mt-3 w-full max-w-2xl px-6">
        <div
          className={`flex items-center gap-3 rounded-2xl border px-4 py-2.5 transition-colors ${
            activeSpeaker === 'seller'
              ? 'border-[#7dd3a8]/45 bg-[#173128]'
              : 'border-emerald-200/10 bg-[#152a23]/80'
          }`}
        >
          <span
            className={`flex h-7 shrink-0 items-center rounded-full px-2.5 text-[10.5px] font-semibold tracking-wide uppercase ${
              activeSpeaker === 'seller'
                ? 'bg-[#7dd3a8] text-[#11221c]'
                : 'bg-[#7dd3a8]/15 text-[#7dd3a8]'
            }`}
          >
            Barista
          </span>
          <p className="text-sm text-[#f5f2ea]/90">{baristaLine}</p>
        </div>
      </div>

      {/* Main Stage */}
      <main className="flex flex-1 flex-col items-center justify-center px-6 py-6">
        {stage === 'tip' ? (
          /* Seller asks for Tip Screen */
          <section
            aria-label="Leave a tip"
            className="burger-card w-full max-w-md rounded-3xl border border-[#7dd3a8]/25 bg-[#162d25] p-7 text-center shadow-[0_24px_70px_rgba(0,0,0,0.45)]"
          >
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-[#e8c47a]/15 text-[#e8c47a]">
              <Heart className="h-6 w-6" aria-hidden="true" />
            </div>
            <h1 className="font-display text-2xl font-semibold text-[#f5f2ea]">
              Would you like to leave a tip?
            </h1>
            <p className="mt-1.5 text-xs text-[#f5f2ea]/60">
              Say <span className="text-[#7dd3a8]">“15%”</span>,{' '}
              <span className="text-[#7dd3a8]">“20%”</span>, or{' '}
              <span className="text-[#7dd3a8]">“no tip”</span>—or tap an option below.
            </p>

            <div className="mt-6 grid grid-cols-2 gap-3">
              {TIP_OPTIONS.map((pct) => {
                const amt = subtotal * (pct / 100);
                return (
                  <button
                    key={pct}
                    type="button"
                    onClick={() => selectTip(pct)}
                    className={`cursor-pointer rounded-2xl border p-4 transition-all ${
                      pct === 15
                        ? 'border-[#7dd3a8]/50 bg-[#7dd3a8]/12 hover:bg-[#7dd3a8]/20'
                        : 'border-emerald-200/12 bg-black/20 hover:border-[#7dd3a8]/35'
                    }`}
                  >
                    <div className="text-lg font-semibold text-[#f5f2ea]">
                      {pct === 0 ? 'No tip' : `${pct}%`}
                    </div>
                    <div className="font-mono-tech mt-0.5 text-xs text-[#f5f2ea]/55">
                      {pct === 0 ? '$0.00' : `+$${amt.toFixed(2)}`}
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="mt-5 text-xs text-[#f5f2ea]/50">
              Order subtotal: <span className="font-mono-tech text-[#f5f2ea]/85">${subtotal.toFixed(2)}</span>
            </div>
          </section>
        ) : stage === 'confirmed' ? (
          /* Final Receipt */
          <section
            aria-label="Order confirmed"
            className="burger-card w-full max-w-lg rounded-3xl border border-[#7dd3a8]/30 bg-[#162d25] p-7 shadow-[0_24px_70px_rgba(0,0,0,0.45)]"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#7dd3a8]/15 text-[#7dd3a8]">
                <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
              </div>
              <div>
                <h1 className="font-display text-2xl font-semibold text-[#f5f2ea]">
                  Order #{orderNumber} Confirmed
                </h1>
                <p className="text-xs text-[#f5f2ea]/55">
                  Crafting your drinks now · Ready at the espresso bar
                </p>
              </div>
            </div>

            <div className="my-5 space-y-3 border-y border-emerald-200/12 py-4">
              {order.map((item) => (
                <div key={item.id} className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-sm font-semibold text-[#f5f2ea]">
                      {TEMP_LABELS[item.temp]} {CAFE_MENU[item.drinkId].name}
                    </div>
                    <div className="mt-0.5 text-xs text-[#f5f2ea]/55">
                      {MILK_LABELS[item.milk]} · {SUGAR_LABELS[item.sugar]} ·{' '}
                      {CAFFEINE_LABELS[item.caffeine]}
                    </div>
                  </div>
                  <span className="font-mono-tech text-xs text-[#f5f2ea]/80">
                    ${getCafeItemPrice(item).toFixed(2)}
                  </span>
                </div>
              ))}
            </div>

            <div className="mb-6 space-y-1.5 text-xs">
              <div className="flex justify-between text-[#f5f2ea]/60">
                <span>Subtotal</span>
                <span className="font-mono-tech">${subtotal.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-[#7dd3a8]">
                <span>Barista Tip ({tipPercent ?? 0}%)</span>
                <span className="font-mono-tech">${tipAmount.toFixed(2)}</span>
              </div>
              <div className="flex items-baseline justify-between pt-2 text-base font-semibold text-[#f5f2ea]">
                <span>Total</span>
                <span className="font-mono-tech text-xl text-[#e8c47a]">
                  ${grandTotal.toFixed(2)}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={resetOrder}
              className="w-full cursor-pointer rounded-full bg-[#f5f2ea] py-3 text-sm font-semibold text-[#11221c] transition-opacity hover:opacity-90"
            >
              Start New Order
            </button>
          </section>
        ) : order.length === 0 ? (
          /* Empty State with 5 Drinks */
          <section className="flex max-w-4xl flex-col items-center text-center">
            <h1 className="font-display text-3xl font-semibold tracking-[-0.02em] text-[#f5f2ea] sm:text-5xl">
              Crafted hot or iced, at the speed of voice.
            </h1>
            <p className="mt-3 max-w-xl text-sm text-[#f5f2ea]/55">
              Customize milk, sugar, caffeine, and hot/iced mid-sentence. Say{' '}
              <span className="text-[#7dd3a8]">“I&apos;m done”</span> when finished and the barista will ask about a tip.
            </p>

            <div className="mt-9 grid w-full grid-cols-2 gap-3.5 sm:grid-cols-5">
              {CAFE_MENU_LIST.map((drink) => (
                <button
                  key={drink.id}
                  type="button"
                  onClick={() => addDrink(drink.id)}
                  className="group flex cursor-pointer flex-col items-center rounded-2xl border border-emerald-200/10 bg-white/[0.025] p-3 text-center transition-all hover:border-[#7dd3a8]/45 hover:bg-white/[0.05]"
                >
                  <div className="mb-2 h-24 w-24">
                    <img
                      src={drink.image}
                      alt={drink.name}
                      className="burger-photo-blend h-full w-full object-contain transition-transform duration-300 group-hover:scale-105"
                      draggable={false}
                    />
                  </div>
                  <span className="text-[13.5px] font-semibold text-[#f5f2ea]">{drink.name}</span>
                  <span className="font-mono-tech mt-0.5 text-[11px] text-[#f5f2ea]/45">
                    ${drink.price.toFixed(2)}
                  </span>
                </button>
              ))}
            </div>
          </section>
        ) : (
          /* Active Drinks Row */
          <section aria-label="Current drink order" className="flex w-full max-w-[1260px] flex-col items-center">
            <h1 className="visually-hidden">Your Café Order</h1>
            <div className="flex w-full flex-wrap items-start justify-center gap-x-6 gap-y-10 sm:gap-x-9">
              {order.map((item, idx) => (
                <CafeDrinkCard
                  key={item.id}
                  item={item}
                  index={idx}
                  isFocused={item.id === lastFocusedId}
                  onUpdate={updateDrink}
                  onRemove={removeDrink}
                />
              ))}
            </div>

            <div className="mt-9 flex flex-wrap items-center justify-center gap-2 text-xs text-[#f5f2ea]/55">
              <span className="text-[#f5f2ea]/35">Add:</span>
              {CAFE_MENU_LIST.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => addDrink(d.id)}
                  className="cursor-pointer rounded-full border border-emerald-200/12 bg-white/[0.03] px-2.5 py-1 text-[11.5px] text-[#f5f2ea]/75 hover:border-[#7dd3a8]/45 hover:text-[#f5f2ea]"
                >
                  + {d.shortName}
                </button>
              ))}
              <span className="mx-1 h-3 w-px bg-emerald-200/15" aria-hidden="true" />
              <button
                type="button"
                onClick={promptForTip}
                className="flex cursor-pointer items-center gap-1.5 rounded-full bg-[#7dd3a8] px-4 py-1.5 text-xs font-semibold text-[#11221c] transition-opacity hover:opacity-90"
              >
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                I&apos;m Done · ${subtotal.toFixed(2)}
              </button>
            </div>
          </section>
        )}
      </main>

      {/* Bottom Floating Voice Bar (Emerald Theme) */}
      <footer className="pb-7 pt-2">
        <div className="mx-auto w-full max-w-[780px] px-4">
          {voiceError && (
            <div
              role="alert"
              className="mb-2.5 rounded-xl border border-red-400/25 bg-red-950/50 px-4 py-2 text-center text-xs text-red-200"
            >
              {voiceError}
            </div>
          )}
          {isSimulating && activeGloss && (
            <div className="mb-2 flex items-center justify-center gap-2 text-xs text-[#f5f2ea]/65">
              <span className="rounded-full border border-[#7dd3a8]/35 bg-[#7dd3a8]/12 px-2.5 py-0.5 text-[11px] font-medium text-[#7dd3a8]">
                {CAFE_DIALOGUES[activeDemo].flag} {CAFE_DIALOGUES[activeDemo].label}
              </span>
              <span className="truncate italic text-[#f5f2ea]/55">“{activeGloss}”</span>
            </div>
          )}
          <div className="relative flex h-[64px] items-center gap-3 rounded-full border border-emerald-200/14 bg-[#162d25]/92 px-5 shadow-[0_14px_44px_rgba(0,0,0,0.45)]">
            <button
              type="button"
              onClick={() => setTypingMode((v) => !v)}
              aria-label="Toggle keyboard input"
              className={`flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full border transition-colors ${
                typingMode
                  ? 'border-[#7dd3a8]/50 bg-[#7dd3a8]/15 text-[#7dd3a8]'
                  : 'border-transparent text-[#f5f2ea]/45 hover:bg-white/5 hover:text-[#f5f2ea]/85'
              }`}
            >
              <Keyboard className="h-4 w-4" aria-hidden="true" />
            </button>

            {typingMode ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const cleaned = draft.trim();
                  if (!cleaned) return;
                  const next = `${fullTranscriptRef.current} ${cleaned}`.trim();
                  fullTranscriptRef.current = next;
                  setCommittedText(next);
                  setDraft('');
                  void evaluateDelta(next, cleaned, true);
                }}
                className="flex min-w-0 flex-1 items-center gap-2"
              >
                <input
                  type="text"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder='Try: "Iced matcha with oat milk and less sugar" or "I am done"'
                  className="w-full bg-transparent text-[15px] text-[#f5f2ea] placeholder:text-[#f5f2ea]/35 focus:outline-none"
                />
                <button
                  type="submit"
                  className="shrink-0 cursor-pointer rounded-full bg-[#7dd3a8]/20 px-3 py-1 text-xs font-medium text-[#7dd3a8]"
                >
                  Send
                </button>
              </form>
            ) : (
              <div
                ref={scrollRef}
                dir={isSimulating && CAFE_DIALOGUES[activeDemo].rtl ? 'rtl' : 'ltr'}
                className="transcript-mask flex min-w-0 flex-1 items-center overflow-x-hidden whitespace-nowrap text-[16px]"
              >
                <div className="ml-auto flex items-center">
                  {!committedText && !interimText ? (
                    <span className="text-[#f5f2ea]/40">
                      {connectionState === 'connecting'
                        ? 'Connecting…'
                        : active
                          ? 'Listening…'
                          : 'Tap the mic to speak…'}
                    </span>
                  ) : (
                    <>
                      <span className="text-[#f5f2ea]/92">{committedText}</span>
                      {interimText && <span className="ml-1.5 text-[#f5f2ea]/50">{interimText}</span>}
                      {active && (
                        <span
                          aria-hidden="true"
                          className="live-caret ml-0.5 inline-block h-[18px] w-[2px] rounded-full bg-[#7dd3a8]"
                        />
                      )}
                    </>
                  )}
                </div>
              </div>
            )}

            <div className="font-mono-tech flex shrink-0 items-center gap-1.5 pl-2 text-[12px] text-[#f5f2ea]/45">
              {isEvaluating && (
                <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-[#7dd3a8] animate-pulse" />
              )}
              <span>{latencyMs !== null ? `${latencyMs} ms` : '— ms'}</span>
            </div>

            <button
              type="button"
              onClick={() => (isListening ? stopListening() : void startListening())}
              aria-label={isListening ? 'Stop voice ordering' : 'Start voice ordering'}
              className={`flex h-[46px] w-[46px] shrink-0 cursor-pointer items-center justify-center rounded-full transition-all ${
                active
                  ? 'bg-[#f5f2ea] text-[#11221c] ring-4 ring-[#7dd3a8]/30'
                  : 'bg-[#f5f2ea]/90 text-[#11221c] hover:bg-[#f5f2ea]'
              }`}
            >
              <span className="flex items-center gap-[3px]" aria-hidden="true">
                {barMultipliers.map((mult, i) => {
                  const h = active ? Math.round(8 + mult * baseEnergy * 16) : Math.round(7 + mult * 7);
                  return (
                    <span
                      key={i}
                      style={{ height: `${h}px` }}
                      className="w-[2.5px] rounded-full bg-[#11221c] transition-[height] duration-75"
                    />
                  );
                })}
              </span>
            </button>
          </div>
        </div>
      </footer>

      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        apiKey={apiKey}
        onSaveApiKey={(k) => {
          setApiKey(k);
          if (k) localStorage.setItem('typesafe_api_key', k);
          else localStorage.removeItem('typesafe_api_key');
          setMode(k ? 'jev' : 'local');
          setModel(k ? 'jev-latest' : 'local-calibrated-demo');
        }}
        geminiKey={geminiKey}
        onSaveGeminiKey={(k) => {
          setGeminiKey(k);
          if (k) localStorage.setItem('gemini_api_key', k);
          else localStorage.removeItem('gemini_api_key');
        }}
        sttModel={sttModel}
        onChangeSttModel={(m) => {
          setSttModel(m);
          localStorage.setItem('gemini_live_model', m);
        }}
        mode={mode}
        model={model}
        hasEnvKey={false}
        hasEnvGeminiKey={false}
        previewingLang={null}
        selectedVoices={{
          'en-US': 'Puck',
          'en-EG': 'Fenrir',
          'en-IN': 'Zephyr',
          'it-IT': 'Aoede',
          'ar-SA': 'Orus',
          'ko-KR': 'Kore',
        }}
        onSelectVoice={() => {}}
        onPreviewVoice={() => {}}
        lastTrace={lastTrace}
        totalCalls={totalCalls}
        totalCostUsd={totalCostUsd}
      />
    </div>
  );
}
