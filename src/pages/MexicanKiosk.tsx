import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Flame,
  Info,
  Keyboard,
  Play,
  Plus,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Square,
  Users,
  UtensilsCrossed,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  ALLERGEN_LABELS,
  ALLERGEN_LIST,
  DIETARY_RULE_LABELS,
  DIETARY_RULE_LIST,
  DONENESS_LABELS,
  MEXICAN_DEMOS,
  MEXICAN_DEMO_ORDER,
  MEXICAN_MENU,
  MEXICAN_MENU_LIST,
  MEXICAN_SPICE_LABELS,
  getDishExclusionReasons,
  isDishSafe,
  type AllergenId,
  type DietaryRuleId,
  type DishCategory,
  type MeatDoneness,
  type MexicanDecideResponse,
  type MexicanDemoId,
  type MexicanDishId,
  type MexicanOrderItem,
  type MexicanSpice,
  type TableGuest,
} from '../../shared/mexicanMenu';
import type { JevDecisionTrace } from '../../shared/menu';
import { SettingsModal } from '../components/SettingsModal';
import type { GeminiLiveModel, RealtimeConnectionState } from '../hooks/useVoiceOrdering';

interface MexicanKioskProps {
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

/** Map each ingredient to a visual icon & allergen flag for the brought-forward Ingredient Spotlight */
function getIngredientVisual(ing: string): { icon: string; alert?: string } {
  const t = ing.toLowerCase();
  if (t.includes('peanut')) return { icon: '🥜', alert: 'Nut Allergen' };
  if (t.includes('almond')) return { icon: '🌰', alert: 'Tree Nut' };
  if (t.includes('sesame')) return { icon: '🫘', alert: 'Sesame' };
  if (t.includes('rum') || t.includes('alcohol')) return { icon: '🥃', alert: 'Alcohol' };
  if (t.includes('pork') || t.includes('carnitas')) return { icon: '🥩', alert: 'Pork' };
  if (t.includes('wheat') || t.includes('flour')) return { icon: '🌾', alert: 'Gluten' };
  if (t.includes('cheese') || t.includes('cotija') || t.includes('oaxaca')) return { icon: '🧀', alert: 'Dairy' };
  if (t.includes('milk') || t.includes('cream') || t.includes('crema') || t.includes('cajeta') || t.includes('butter')) {
    return { icon: '🥛', alert: 'Dairy' };
  }
  if (t.includes('egg')) return { icon: '🥚', alert: 'Egg' };
  if (t.includes('avocado')) return { icon: '🥑' };
  if (t.includes('jalapeño') || t.includes('chile') || t.includes('tajín')) return { icon: '🌶️' };
  if (t.includes('lime')) return { icon: '🍋‍🟩' };
  if (t.includes('onion')) return { icon: '🧅' };
  if (t.includes('tomato')) return { icon: '🍅' };
  if (t.includes('cilantro') || t.includes('oregano') || t.includes('bay')) return { icon: '🌿' };
  if (t.includes('corn') || t.includes('tortilla')) return { icon: '🌽' };
  if (t.includes('chicken')) return { icon: '🍗' };
  if (t.includes('beef') || t.includes('consommé')) return { icon: '🥩' };
  if (t.includes('chocolate')) return { icon: '🍫' };
  if (t.includes('rice')) return { icon: '🍚' };
  if (t.includes('strawberr')) return { icon: '🍓' };
  if (t.includes('cinnamon') || t.includes('sugar') || t.includes('vanilla')) return { icon: '✨' };
  if (t.includes('salt')) return { icon: '🧂' };
  return { icon: '🍽️' };
}

const CATEGORIES: Array<{ id: DishCategory; title: string }> = [
  { id: 'appetizer', title: 'Appetizers' },
  { id: 'meal', title: 'Mains' },
  { id: 'dessert', title: 'Desserts' },
];

const SPICE_OPTS: MexicanSpice[] = ['mild', 'medium', 'spicy'];
const DONENESS_OPTS: MeatDoneness[] = ['medium_rare', 'medium', 'well_done'];

export function MexicanKiosk({ onNavigate }: MexicanKioskProps) {
  const [apiKey, setApiKey] = useState(() => localStorage.getItem('typesafe_api_key') ?? '');
  const [geminiKey, setGeminiKey] = useState(() => localStorage.getItem('gemini_api_key') ?? '');
  const [sttModel, setSttModel] = useState<GeminiLiveModel>(
    () =>
      (localStorage.getItem('gemini_live_model') as GeminiLiveModel) ||
      'gemini-2.5-flash-native-audio-preview-12-2025',
  );
  const [settingsOpen, setSettingsOpen] = useState(false);

  const [order, setOrder] = useState<MexicanOrderItem[]>([]);
  const [guests, setGuests] = useState<TableGuest[]>([]);
  const [activeGuestId, setActiveGuestId] = useState<string>('shared');
  const [inspectedDishId, setInspectedDishId] = useState<MexicanDishId | null>(null);
  const [spotlightAssignee, setSpotlightAssignee] = useState<string>('shared');
  const [avoidAllergens, setAvoidAllergens] = useState<AllergenId[]>([]);
  const [dietaryRules, setDietaryRules] = useState<DietaryRuleId[]>([]);
  const [orderFinished, setOrderFinished] = useState(false);
  const [orderNumber, setOrderNumber] = useState(() => Math.floor(20 + Math.random() * 75));
  const [answerBanner, setAnswerBanner] = useState<string | null>(
    'Say your party size (“3 adults and 1 kid”), ask about any dish’s ingredients or allergies, or click a dish to inspect it visually.',
  );

  const [committedText, setCommittedText] = useState('');
  const [interimText, setInterimText] = useState('');
  const [activeGloss, setActiveGloss] = useState<string | null>(null);
  const [activeDemo, setActiveDemo] = useState<MexicanDemoId>('en-US');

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

  const orderRef = useRef<MexicanOrderItem[]>([]);
  const guestsRef = useRef<TableGuest[]>([]);
  const activeGuestRef = useRef<string>('shared');
  const inspectedRef = useRef<MexicanDishId | null>(null);
  const allergensRef = useRef<AllergenId[]>([]);
  const rulesRef = useRef<DietaryRuleId[]>([]);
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
    guestsRef.current = guests;
  }, [guests]);
  useEffect(() => {
    activeGuestRef.current = activeGuestId;
  }, [activeGuestId]);
  useEffect(() => {
    inspectedRef.current = inspectedDishId;
  }, [inspectedDishId]);
  useEffect(() => {
    allergensRef.current = avoidAllergens;
  }, [avoidAllergens]);
  useEffect(() => {
    rulesRef.current = dietaryRules;
  }, [dietaryRules]);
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

  const evaluateDelta = useCallback(
    async (transcript: string, delta: string) => {
      const cleaned = delta.trim();
      if (cleaned.length < 2) return;
      setIsEvaluating(true);
      const t0 = performance.now();
      try {
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (apiKey.trim()) headers['X-TypeSafe-Api-Key'] = apiKey.trim();
        const res = await fetch('/api/mexican/decide', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            transcript,
            delta: cleaned,
            order: orderRef.current,
            guests: guestsRef.current,
            activeGuestId: activeGuestRef.current,
            inspectedDishId: inspectedRef.current,
            avoidAllergens: allergensRef.current,
            dietaryRules: rulesRef.current,
          }),
        });
        if (!res.ok) return;
        const data = (await res.json()) as MexicanDecideResponse;
        setLatencyMs(Math.max(data.latencyMs, Math.round(performance.now() - t0)));
        setMode(data.mode);
        setModel(data.model);
        setLastTrace(data.trace);
        setTotalCalls((c) => c + 1);
        setTotalCostUsd((c) => c + data.estimatedCostUsd);

        if (data.changed) {
          orderRef.current = data.order;
          guestsRef.current = data.guests ?? [];
          const nextActive = data.activeGuestId ?? activeGuestRef.current;
          activeGuestRef.current = nextActive;
          const nextSpotlight =
            data.trace.action === 'inspect_dish' ? data.inspectedDishId : null;
          inspectedRef.current = nextSpotlight;
          allergensRef.current = data.avoidAllergens;
          rulesRef.current = data.dietaryRules;
          setOrder(data.order);
          setGuests(data.guests ?? []);
          setActiveGuestId(nextActive);
          setSpotlightAssignee(nextActive);
          setInspectedDishId(nextSpotlight);
          setAvoidAllergens(data.avoidAllergens);
          setDietaryRules(data.dietaryRules);
          if (data.answerBanner) setAnswerBanner(data.answerBanner);
          if (data.orderFinished) {
            setOrderFinished(true);
            setInspectedDishId(null);
            setOrderNumber(Math.floor(20 + Math.random() * 75));
          }
          consumedCharsRef.current = transcript.length;
        }
      } finally {
        setIsEvaluating(false);
      }
    },
    [apiKey],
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
      const params = new URLSearchParams({
        model: sttModel,
        kiosk: 'mexican',
        apiKey: geminiKey.trim(),
      });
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
            turnInterim += msg.delta;
            const combined = `${committed} ${turnInterim}`.trim();
            setCommittedText(committed);
            setInterimText(turnInterim.trim());
            if (debounceRef.current) window.clearTimeout(debounceRef.current);
            debounceRef.current = window.setTimeout(() => {
              const delta = combined.slice(consumedCharsRef.current).trim();
              if (delta.length >= 2) void evaluateDelta(combined, delta);
            }, 180);
          } else if (msg.type === 'turn_complete') {
            if (turnInterim.trim()) {
              committed = `${committed} ${turnInterim.trim()}`.trim();
              turnInterim = '';
              fullTranscriptRef.current = committed;
              setCommittedText(committed);
              setInterimText('');
              const delta = committed.slice(consumedCharsRef.current).trim();
              if (delta.length >= 2) void evaluateDelta(committed, delta);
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

  // Customer-only single-clip Gemini TTS simulation synced to audio.currentTime
  const playDemo = useCallback(
    async (demoId: MexicanDemoId) => {
      if (isListeningRef.current) stopListening();
      stopAudio();
      demoAbortRef.current = false;
      setVoiceError(null);
      setActiveDemo(demoId);
      setIsSimulating(true);

      orderRef.current = [];
      guestsRef.current = [];
      activeGuestRef.current = 'shared';
      allergensRef.current = [];
      rulesRef.current = [];
      inspectedRef.current = null;
      consumedCharsRef.current = 0;
      fullTranscriptRef.current = '';
      setOrder([]);
      setGuests([]);
      setActiveGuestId('shared');
      setSpotlightAssignee('shared');
      setAvoidAllergens([]);
      setDietaryRules([]);
      setOrderFinished(false);
      setInspectedDishId(null);
      setCommittedText('');
      setInterimText('');
      setActiveGloss(null);

      const script = MEXICAN_DEMOS[demoId];
      const fullText = script.clauses.map((c) => c.text).join(' ');
      let audioEl: HTMLAudioElement | null = null;
      let totalDurMs = script.clauses.reduce((acc, c) => acc + c.text.split(' ').length * 290 + 450, 0);
      let endedPromise: Promise<void> = Promise.resolve();

      if (soundEnabledRef.current) {
        try {
          const headers: Record<string, string> = { 'Content-Type': 'application/json' };
          if (geminiKey.trim()) headers['X-Gemini-Api-Key'] = geminiKey.trim();
          const res = await fetch('/api/tts', {
            method: 'POST',
            headers,
            body: JSON.stringify({
              text: fullText,
              voiceName: script.voice,
              lang: script.id,
              ttsStyle: script.ttsStyle,
            }),
          });
          if (res.ok && !demoAbortRef.current) {
            const blob = await res.blob();
            const url = URL.createObjectURL(blob);
            const audio = new Audio(url);
            activeAudioRef.current = audio;
            audioEl = audio;
            let resolveStart!: (d: number) => void;
            let resolveEnd!: () => void;
            let sDone = false;
            let eDone = false;
            const started = new Promise<number>((r) => {
              resolveStart = r;
            });
            endedPromise = new Promise<void>((r) => {
              resolveEnd = r;
            });
            const onStart = () => {
              if (!sDone) {
                sDone = true;
                resolveStart(
                  Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration * 1000 : totalDurMs,
                );
              }
            };
            const onEnd = () => {
              onStart();
              if (!eDone) {
                eDone = true;
                URL.revokeObjectURL(url);
                if (activeAudioRef.current === audio) activeAudioRef.current = null;
                resolveEnd();
              }
            };
            audio.onplaying = onStart;
            audio.onended = onEnd;
            audio.onerror = onEnd;
            audio.play().catch(onEnd);
            totalDurMs = await started;
          }
        } catch {
          // continue visual simulation
        }
      }

      const clauseWeights = script.clauses.map((c, idx) => {
        const words = c.text.split(' ');
        const wordWeights = words.map((w) => Math.max(3, w.length) + (w.endsWith(',') ? 4 : 0));
        const pause = idx < script.clauses.length - 1 ? 11 : 2;
        return { clause: c, words, wordWeights, pause };
      });
      const totalW = clauseWeights.reduce(
        (sum, cw) => sum + cw.wordWeights.reduce((a, b) => a + b, 0) + cw.pause,
        0,
      );

      let evalChain = Promise.resolve();
      let accW = 0;
      let committed = '';

      for (const cw of clauseWeights) {
        if (demoAbortRef.current) break;
        setActiveGloss(cw.clause.gloss ?? null);
        let partial = '';

        for (let w = 0; w < cw.words.length; w++) {
          if (demoAbortRef.current) break;
          accW += cw.wordWeights[w];
          const targetMs = (accW / totalW) * totalDurMs;
          if (audioEl) {
            while (!demoAbortRef.current && !audioEl.ended && !audioEl.paused) {
              const curMs = audioEl.currentTime * 1000;
              if (curMs >= targetMs) break;
              await new Promise((r) => setTimeout(r, Math.min(45, Math.max(15, targetMs - curMs))));
            }
          } else {
            await new Promise((r) => setTimeout(r, 210));
          }
          if (demoAbortRef.current) break;
          partial = partial ? `${partial} ${cw.words[w]}` : cw.words[w];
          setCommittedText(committed);
          setInterimText(partial);

          if (w === cw.words.length - 1) {
            const combined = `${committed} ${partial}`.trim();
            evalChain = evalChain.then(async () => {
              if (demoAbortRef.current) return;
              const delta = combined.slice(consumedCharsRef.current).trim();
              if (delta.length >= 2) await evaluateDelta(combined, delta);
            });
          }
        }

        accW += cw.pause;
        committed = `${committed} ${cw.clause.text}`.trim();
        fullTranscriptRef.current = committed;
        setCommittedText(committed);
        setInterimText('');
      }

      await Promise.all([endedPromise, evalChain]);
      setIsSimulating(false);
    },
    [evaluateDelta, geminiKey, stopAudio, stopListening],
  );

  const stopDemo = useCallback(() => {
    demoAbortRef.current = true;
    stopAudio();
    setIsSimulating(false);
  }, [stopAudio]);

  const selectActiveGuest = (guestId: string) => {
    activeGuestRef.current = guestId;
    setActiveGuestId(guestId);
    setSpotlightAssignee(guestId);
    if (guestId === 'shared') {
      rulesRef.current = [];
      allergensRef.current = [];
      setDietaryRules([]);
      setAvoidAllergens([]);
      setAnswerBanner(
        'Ordering for Shared Table — full menu unlocked. Tap a guest or say their name to switch.',
      );
      return;
    }
    const guest = guestsRef.current.find((g) => g.id === guestId);
    if (guest) {
      rulesRef.current = [...guest.rules];
      allergensRef.current = [...guest.avoidAllergens];
      setDietaryRules([...guest.rules]);
      setAvoidAllergens([...guest.avoidAllergens]);
      const ruleText =
        guest.rules.length > 0
          ? `${guest.rules.map((r) => DIETARY_RULE_LABELS[r]).join(' & ')} filter active`
          : 'full menu unlocked (eats everything)';
      setAnswerBanner(`Ordering for ${guest.label} — ${ruleText}.`);
    }
  };

  const toggleRule = (rule: DietaryRuleId) => {
    setDietaryRules((prev) => {
      const next = prev.includes(rule) ? prev.filter((r) => r !== rule) : [...prev, rule];
      rulesRef.current = next;
      // Only remove unsafe items for the active guest (don't wipe other guests' dishes)
      setOrder((ord) =>
        ord.filter(
          (o) =>
            (guestsRef.current.length > 0 && o.assignedTo !== activeGuestRef.current) ||
            isDishSafe(MEXICAN_MENU[o.dishId], avoidAllergens, next),
        ),
      );
      return next;
    });
  };

  const toggleAllergen = (a: AllergenId) => {
    setAvoidAllergens((prev) => {
      const next = prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a];
      allergensRef.current = next;
      setOrder((ord) =>
        ord.filter(
          (o) =>
            (guestsRef.current.length > 0 && o.assignedTo !== activeGuestRef.current) ||
            isDishSafe(MEXICAN_MENU[o.dishId], next, dietaryRules),
        ),
      );
      return next;
    });
  };

  const addGuest = (kind: 'adult' | 'kid') => {
    setGuests((prev) => {
      const count = prev.filter((g) => g.kind === kind).length + 1;
      const id = `${kind}_${count}`;
      const label = kind === 'adult' ? `Adult ${count}` : count === 1 ? 'Kid' : `Kid ${count}`;
      return [...prev, { id, label, kind, rules: [], avoidAllergens: [] }];
    });
  };

  const addDish = (dishId: MexicanDishId, assignee = 'shared') => {
    const dish = MEXICAN_MENU[dishId];
    const guestObj = guests.find((g) => g.id === assignee);
    const noPork =
      Boolean(guestObj?.rules.includes('no_pork') || guestObj?.rules.includes('halal')) ||
      dietaryRules.includes('halal') ||
      dietaryRules.includes('kosher') ||
      dietaryRules.includes('no_pork');
    setOrderFinished(false);
    setOrder((prev) => {
      const existing = prev.find((o) => o.dishId === dishId && o.assignedTo === assignee);
      if (existing) {
        return prev.map((o) =>
          o.id === existing.id ? { ...o, quantity: o.quantity + 1, justUpdated: Date.now() } : o,
        );
      }
      return [
        ...prev,
        {
          id: `${dishId}-${assignee}-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          dishId,
          quantity: 1,
          spice: assignee.startsWith('kid') ? 'mild' : (dish.spice.toLowerCase() as MexicanSpice),
          doneness: dish.isMeat ? 'medium' : undefined,
          includePork: dish.containsPork ? !noPork : undefined,
          assignedTo: assignee,
          justUpdated: Date.now(),
        },
      ];
    });
  };

  const updateOrderItem = (
    itemId: string,
    patch: Partial<Pick<MexicanOrderItem, 'spice' | 'doneness' | 'includePork' | 'assignedTo'>>,
  ) => {
    setOrder((prev) =>
      prev.map((o) => (o.id === itemId ? { ...o, ...patch, justUpdated: Date.now() } : o)),
    );
  };

  const removeOrderItem = (itemId: string) => {
    setOrder((prev) => prev.filter((o) => o.id !== itemId));
  };

  const resetAll = () => {
    stopDemo();
    orderRef.current = [];
    guestsRef.current = [];
    activeGuestRef.current = 'shared';
    allergensRef.current = [];
    rulesRef.current = [];
    consumedCharsRef.current = 0;
    fullTranscriptRef.current = '';
    setOrder([]);
    setGuests([]);
    setActiveGuestId('shared');
    setSpotlightAssignee('shared');
    setAvoidAllergens([]);
    setDietaryRules([]);
    setOrderFinished(false);
    setInspectedDishId(null);
    setCommittedText('');
    setInterimText('');
    setActiveGloss(null);
    setAnswerBanner(
      'Say your party size (“3 adults and 1 kid”), ask about any dish’s ingredients or allergies, or click a dish to inspect it visually.',
    );
  };

  useEffect(() => {
    return () => {
      demoAbortRef.current = true;
      stopAudio();
      wsRef.current?.close();
      cleanupMic();
    };
  }, [cleanupMic, stopAudio]);

  const inspectedDish = inspectedDishId ? MEXICAN_MENU[inspectedDishId] : null;
  const orderTotal = order.reduce((sum, o) => sum + MEXICAN_MENU[o.dishId].price * o.quantity, 0);
  const hasFilters = avoidAllergens.length > 0 || dietaryRules.length > 0;
  const barMultipliers = [0.55, 0.9, 1.0, 0.85, 0.5];
  const active = isListening || isSimulating;
  const baseEnergy = isSimulating ? 0.55 : isListening ? Math.max(0.22, micLevel) : 0.14;

  const assigneeOptions: Array<{ id: string; label: string }> = [
    { id: 'shared', label: 'Shared Table' },
    ...guests.map((g) => ({
      id: g.id,
      label: g.rules.length
        ? `${g.label} (${g.rules.map((r) => DIETARY_RULE_LABELS[r]).join(', ')})`
        : g.label,
    })),
  ];

  // Group receipt items by Shared Table + each Guest
  const groupedReceiptKeys = Array.from(new Set(order.map((o) => o.assignedTo)));

  return (
    <div className="flex min-h-screen flex-col bg-[#1a1210] text-[#faf3e8]">
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-3 px-6 pt-5 pb-2 sm:px-8">
        <div className="flex items-center gap-3">
          <span className="font-display flex items-center gap-2 text-lg font-semibold tracking-tight text-[#faf3e8]">
            <UtensilsCrossed className="h-4 w-4 text-[#e86f42]" aria-hidden="true" />
            Jevtore Cantina
          </span>
          <nav
            aria-label="Kiosk demos"
            className="flex items-center rounded-full border border-orange-200/12 bg-black/25 p-0.5 text-[11px]"
          >
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="cursor-pointer rounded-full px-2.5 py-0.5 text-[#faf3e8]/55 hover:text-[#faf3e8]"
            >
              Burgers
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/cafe')}
              className="cursor-pointer rounded-full px-2.5 py-0.5 text-[#faf3e8]/55 hover:text-[#faf3e8]"
            >
              Café
            </button>
            <span className="rounded-full bg-[#e86f42]/22 px-2.5 py-0.5 font-medium text-[#e86f42]">
              Cantina
            </span>
          </nav>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSoundEnabled((v) => !v)}
            aria-label={soundEnabled ? 'Mute voice' : 'Unmute voice'}
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-orange-200/12 bg-white/[0.04] text-[#faf3e8]/75 hover:bg-white/[0.08]"
          >
            {soundEnabled ? (
              <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <VolumeX className="h-3.5 w-3.5 text-[#faf3e8]/40" aria-hidden="true" />
            )}
          </button>

          {/* Customer-only Simulation Strip */}
          <div
            className="flex items-center rounded-full border border-orange-200/12 bg-black/25 p-0.5"
            role="group"
            aria-label="Simulate customer asking about ingredients, allergies, or family ordering"
          >
            {MEXICAN_DEMO_ORDER.map((id) => {
              const meta = MEXICAN_DEMOS[id];
              const playingThis = isSimulating && activeDemo === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => (playingThis ? stopDemo() : void playDemo(id))}
                  className={`flex h-7 cursor-pointer items-center gap-1 rounded-full px-2.5 text-[11.5px] font-medium transition-colors ${
                    playingThis
                      ? 'bg-[#e86f42]/25 text-[#f0b443]'
                      : 'text-[#faf3e8]/70 hover:bg-white/[0.06] hover:text-[#faf3e8]'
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
            className="flex h-8 cursor-pointer items-center gap-2 rounded-full border border-orange-200/12 bg-white/[0.04] px-3.5 text-xs font-medium text-[#faf3e8]/85 hover:bg-white/[0.08]"
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                mode === 'jev' ? 'bg-[#4ade80]' : 'bg-[#f0b443]'
              }`}
            />
            <span>{mode === 'jev' ? 'Jev Live' : 'Local Demo'}</span>
            <SlidersHorizontal className="h-3 w-3 opacity-50" aria-hidden="true" />
          </button>

          {(order.length > 0 || guests.length > 0 || hasFilters) && (
            <button
              type="button"
              onClick={resetAll}
              className="flex h-8 cursor-pointer items-center gap-1.5 rounded-full border border-orange-200/12 bg-white/[0.03] px-3 text-xs text-[#faf3e8]/65 hover:text-[#faf3e8]"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              Reset
            </button>
          )}
        </div>
      </header>

      {/* Dietary, Religious & Allergen Filter Strip */}
      <div className="mx-auto mt-2 flex w-full max-w-6xl flex-wrap items-center justify-center gap-1.5 px-6">
        {DIETARY_RULE_LIST.map((rule) => {
          const activeRule = dietaryRules.includes(rule);
          return (
            <button
              key={rule}
              type="button"
              onClick={() => toggleRule(rule)}
              className={`cursor-pointer rounded-full border px-3 py-1 text-[11.5px] font-medium transition-colors ${
                activeRule
                  ? 'border-[#e86f42] bg-[#e86f42]/20 text-[#f0b443]'
                  : 'border-orange-200/10 bg-white/[0.025] text-[#faf3e8]/60 hover:border-orange-200/25 hover:text-[#faf3e8]'
              }`}
            >
              {activeRule ? `✓ ${DIETARY_RULE_LABELS[rule]}` : DIETARY_RULE_LABELS[rule]}
            </button>
          );
        })}
        <span className="mx-1 h-3.5 w-px bg-orange-200/15" aria-hidden="true" />
        {ALLERGEN_LIST.map((a) => {
          const activeAllergen = avoidAllergens.includes(a);
          return (
            <button
              key={a}
              type="button"
              onClick={() => toggleAllergen(a)}
              className={`cursor-pointer rounded-full border px-2.5 py-1 text-[11px] transition-colors ${
                activeAllergen
                  ? 'border-red-400/60 bg-red-500/20 text-red-200'
                  : 'border-orange-200/10 bg-white/[0.02] text-[#faf3e8]/50 hover:border-orange-200/25 hover:text-[#faf3e8]'
              }`}
            >
              {activeAllergen ? `✕ No ${ALLERGEN_LABELS[a]}` : `No ${ALLERGEN_LABELS[a]}`}
            </button>
          );
        })}
      </div>

      {/* Party / Table Guests Strip (clickable to switch who you're ordering for & sync their dietary filter) */}
      <div className="mx-auto mt-2.5 flex w-full max-w-6xl flex-wrap items-center justify-center gap-2 px-6">
        <span className="inline-flex items-center gap-1.5 text-[11px] text-[#faf3e8]/50">
          <Users className="h-3.5 w-3.5 text-[#f0b443]" aria-hidden="true" />
          Ordering for:
        </span>
        <button
          type="button"
          onClick={() => selectActiveGuest('shared')}
          className={`cursor-pointer rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-all ${
            activeGuestId === 'shared'
              ? 'border-[#e86f42] bg-[#e86f42]/25 text-[#faf3e8] ring-2 ring-[#e86f42]/35'
              : 'border-orange-200/15 bg-white/[0.04] text-[#faf3e8]/75 hover:border-orange-200/35 hover:text-[#faf3e8]'
          }`}
        >
          Shared Table
        </button>
        {guests.map((g) => {
          const isActive = activeGuestId === g.id;
          return (
            <button
              key={g.id}
              type="button"
              onClick={() => selectActiveGuest(g.id)}
              className={`inline-flex cursor-pointer items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-all ${
                isActive
                  ? 'border-[#e86f42] bg-[#e86f42]/25 text-[#faf3e8] ring-2 ring-[#e86f42]/40'
                  : g.kind === 'kid'
                    ? 'border-sky-300/35 bg-sky-500/15 text-sky-200 hover:border-sky-300/60'
                    : g.rules.length > 0
                      ? 'border-[#f0b443]/45 bg-[#f0b443]/15 text-[#f0b443] hover:border-[#f0b443]'
                      : 'border-orange-200/15 bg-white/[0.05] text-[#faf3e8]/80 hover:border-orange-200/35'
              }`}
            >
              {isActive && <span className="h-1.5 w-1.5 rounded-full bg-[#f0b443]" aria-hidden="true" />}
              {g.label}
              {g.rules.length > 0 && (
                <span className="text-[10px] opacity-85">
                  · {g.rules.map((r) => DIETARY_RULE_LABELS[r]).join(', ')}
                </span>
              )}
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => addGuest('adult')}
          className="cursor-pointer rounded-full border border-dashed border-orange-200/20 px-2 py-0.5 text-[10.5px] text-[#faf3e8]/55 hover:border-[#f0b443]/50 hover:text-[#faf3e8]"
        >
          + Adult
        </button>
        <button
          type="button"
          onClick={() => addGuest('kid')}
          className="cursor-pointer rounded-full border border-dashed border-orange-200/20 px-2 py-0.5 text-[10.5px] text-[#faf3e8]/55 hover:border-sky-300/50 hover:text-[#faf3e8]"
        >
          + Kid
        </button>
      </div>

      {/* Live Visual Explanation Banner */}
      {answerBanner && !orderFinished && (
        <div className="mx-auto mt-3 w-full max-w-4xl px-6">
          <div className="flex items-center gap-2.5 rounded-2xl border border-[#e86f42]/25 bg-[#241814]/90 px-4 py-2 text-xs text-[#faf3e8]/90 sm:text-sm">
            <Info className="h-4 w-4 shrink-0 text-[#f0b443]" aria-hidden="true" />
            <span>{answerBanner}</span>
          </div>
        </div>
      )}

      {/* Main Stage */}
      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-6 py-4 lg:flex-row">
        {orderFinished ? (
          /* Grouped Table Receipt View */
          <section
            aria-label="Order confirmed"
            className="burger-card mx-auto my-auto w-full max-w-lg rounded-3xl border border-[#f0b443]/30 bg-[#241814] p-7 shadow-[0_24px_70px_rgba(0,0,0,0.55)]"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#4ade80]/15 text-[#4ade80]">
                <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
              </div>
              <div>
                <h1 className="font-display text-2xl font-semibold text-[#faf3e8]">
                  Table Order #{orderNumber} Confirmed
                </h1>
                <p className="text-xs text-[#faf3e8]/55">
                  {guests.length > 0
                    ? `${guests.length} guests · Organized by person & shared table`
                    : 'Prepared fresh in our Mexican kitchen'}
                </p>
              </div>
            </div>

            {hasFilters && (
              <div className="mt-4 rounded-xl border border-[#f0b443]/30 bg-[#f0b443]/10 px-3.5 py-2 text-xs text-[#f0b443]">
                <strong>Kitchen Dietary Note:</strong>{' '}
                {[
                  ...dietaryRules.map((r) => DIETARY_RULE_LABELS[r]),
                  ...avoidAllergens.map((a) => `No ${ALLERGEN_LABELS[a]}`),
                ].join(' · ')}
              </div>
            )}

            <div className="my-5 space-y-4 border-y border-orange-200/10 py-4">
              {groupedReceiptKeys.map((key) => {
                const label =
                  assigneeOptions.find((a) => a.id === key)?.label ||
                  (key === 'shared' ? 'Shared Table' : key);
                const items = order.filter((o) => o.assignedTo === key);
                return (
                  <div key={key}>
                    <div className="mb-1.5 text-[11px] font-semibold tracking-wide text-[#e86f42] uppercase">
                      {label}
                    </div>
                    <div className="space-y-2 pl-2">
                      {items.map((o) => {
                        const dish = MEXICAN_MENU[o.dishId];
                        return (
                          <div key={o.id} className="flex items-start justify-between gap-3">
                            <div>
                              <div className="text-sm font-semibold text-[#faf3e8]">
                                {o.quantity}× {dish.name}
                              </div>
                              <div className="text-xs text-[#faf3e8]/55">
                                {MEXICAN_SPICE_LABELS[o.spice]}
                                {o.doneness ? ` · ${DONENESS_LABELS[o.doneness]}` : ''}
                                {o.includePork !== undefined
                                  ? ` · ${o.includePork ? 'With Pork' : 'Beef Only (No Pork)'}`
                                  : ''}
                              </div>
                            </div>
                            <span className="font-mono-tech text-xs text-[#faf3e8]/80">
                              ${(dish.price * o.quantity).toFixed(2)}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="mb-6 flex items-baseline justify-between">
              <span className="text-sm text-[#faf3e8]/65">Total</span>
              <span className="font-mono-tech text-xl font-semibold text-[#f0b443]">
                ${orderTotal.toFixed(2)}
              </span>
            </div>

            <button
              type="button"
              onClick={resetAll}
              className="w-full cursor-pointer rounded-full bg-[#faf3e8] py-3 text-sm font-semibold text-[#1a1210] hover:opacity-90"
            >
              Start New Table Order
            </button>
          </section>
        ) : (
          <>
            {/* Left / Center: 3-Category Mexican Menu Grid */}
            <div className="flex-1 space-y-5">
              {CATEGORIES.map((cat) => {
                const dishes = MEXICAN_MENU_LIST.filter((d) => d.category === cat.id);
                return (
                  <section key={cat.id} aria-label={cat.title}>
                    <h2 className="mb-2.5 text-xs font-semibold tracking-wider text-[#f0b443]/80 uppercase">
                      {cat.title}
                    </h2>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {dishes.map((dish) => {
                        const reasons = getDishExclusionReasons(dish, avoidAllergens, dietaryRules);
                        const safe = reasons.length === 0;
                        const countInCart = order
                          .filter((o) => o.dishId === dish.id)
                          .reduce((s, o) => s + o.quantity, 0);

                        return (
                          <div
                            key={dish.id}
                            onClick={() => {
                              setSpotlightAssignee(activeGuestRef.current);
                              setInspectedDishId(dish.id);
                            }}
                            role="button"
                            tabIndex={0}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                setSpotlightAssignee(activeGuestRef.current);
                                setInspectedDishId(dish.id);
                              }
                            }}
                            className={`group relative flex cursor-pointer items-center gap-3.5 rounded-2xl border p-3 transition-all ${
                              !safe
                                ? 'border-red-500/20 bg-black/25 opacity-45 grayscale-[40%]'
                                : 'border-orange-200/10 bg-white/[0.025] hover:border-[#e86f42]/50 hover:bg-[#241814]'
                            }`}
                          >
                            <img
                              src={dish.image}
                              alt={dish.name}
                              className="burger-photo-blend h-20 w-20 shrink-0 object-contain"
                              draggable={false}
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-baseline justify-between gap-2">
                                <h3 className="truncate text-sm font-semibold text-[#faf3e8]">
                                  {dish.name}
                                </h3>
                                <span className="font-mono-tech text-xs text-[#f0b443]">
                                  ${dish.price.toFixed(2)}
                                </span>
                              </div>
                              <p className="mt-0.5 line-clamp-2 text-[11.5px] text-[#faf3e8]/55">
                                {dish.description}
                              </p>

                              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                                {!safe ? (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-red-500/20 px-2 py-0.5 text-[10px] font-medium text-red-200">
                                    <AlertTriangle className="h-2.5 w-2.5" aria-hidden="true" />
                                    {reasons[0]}
                                  </span>
                                ) : hasFilters ? (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-[#4ade80]/15 px-2 py-0.5 text-[10px] font-medium text-[#4ade80]">
                                    <ShieldCheck className="h-2.5 w-2.5" aria-hidden="true" />
                                    Safe
                                  </span>
                                ) : (
                                  <span className="text-[10px] text-[#faf3e8]/40">
                                    Tap for ingredients
                                  </span>
                                )}

                                {safe && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      addDish(dish.id, activeGuestId);
                                    }}
                                    className="ml-auto inline-flex cursor-pointer items-center gap-1 rounded-full border border-[#e86f42]/40 bg-[#e86f42]/15 px-2.5 py-0.5 text-[10.5px] font-medium text-[#faf3e8] hover:bg-[#e86f42]/30"
                                  >
                                    <Plus className="h-2.5 w-2.5" aria-hidden="true" />
                                    {countInCart > 0 ? `In Order (${countInCart})` : 'Add'}
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                );
              })}
            </div>

            {/* Right Sidebar: Live Table Order Tray */}
            {order.length > 0 && (
              <aside className="flex w-full shrink-0 flex-col gap-4 lg:w-[340px]">
                <div className="rounded-3xl border border-orange-200/14 bg-[#241814] p-4">
                  <div className="mb-3 flex items-center justify-between">
                    <h2 className="text-sm font-semibold text-[#faf3e8]">Table Order</h2>
                    <span className="font-mono-tech text-xs text-[#f0b443]">
                      ${orderTotal.toFixed(2)}
                    </span>
                  </div>

                  <div className="space-y-3">
                    {order.map((o) => {
                      const dish = MEXICAN_MENU[o.dishId];
                      return (
                        <div
                          key={o.id}
                          className="rounded-2xl border border-orange-200/10 bg-black/25 p-3"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-[#faf3e8]">
                              {o.quantity}× {dish.shortName}
                            </span>
                            <button
                              type="button"
                              onClick={() => removeOrderItem(o.id)}
                              aria-label={`Remove ${dish.name}`}
                              className="cursor-pointer text-[#faf3e8]/45 hover:text-[#faf3e8]"
                            >
                              <X className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </div>

                          {/* Assign to Guest / Shared Table */}
                          <div className="mt-1.5">
                            <select
                              aria-label={`Assign ${dish.name} to guest`}
                              value={o.assignedTo}
                              onChange={(e) =>
                                updateOrderItem(o.id, { assignedTo: e.target.value })
                              }
                              className="w-full rounded-lg border border-orange-200/12 bg-[#1a1210] px-2 py-1 text-[10.5px] font-medium text-[#f0b443] focus:outline-none"
                            >
                              {assigneeOptions.map((opt) => (
                                <option key={opt.id} value={opt.id}>
                                  For: {opt.label}
                                </option>
                              ))}
                            </select>
                          </div>

                          {/* Spice selector */}
                          <div className="mt-2 flex items-center gap-1">
                            {SPICE_OPTS.map((sp) => (
                              <button
                                key={sp}
                                type="button"
                                onClick={() => updateOrderItem(o.id, { spice: sp })}
                                className={`flex-1 cursor-pointer rounded-full py-0.5 text-[10px] font-medium transition-colors ${
                                  o.spice === sp
                                    ? 'bg-[#e86f42] text-[#1a1210]'
                                    : 'bg-white/[0.04] text-[#faf3e8]/55 hover:text-[#faf3e8]'
                                }`}
                              >
                                {MEXICAN_SPICE_LABELS[sp]}
                              </button>
                            ))}
                          </div>

                          {/* Meat Doneness selector */}
                          {dish.isMeat && o.doneness && (
                            <div className="mt-1.5 flex items-center gap-1">
                              {DONENESS_OPTS.map((dn) => (
                                <button
                                  key={dn}
                                  type="button"
                                  onClick={() => updateOrderItem(o.id, { doneness: dn })}
                                  className={`flex-1 cursor-pointer rounded-full py-0.5 text-[10px] font-medium transition-colors ${
                                    o.doneness === dn
                                      ? 'bg-[#f0b443] text-[#1a1210]'
                                      : 'bg-white/[0.04] text-[#faf3e8]/55 hover:text-[#faf3e8]'
                                  }`}
                                >
                                  {DONENESS_LABELS[dn]}
                                </button>
                              ))}
                            </div>
                          )}

                          {/* Pork toggle */}
                          {dish.containsPork && o.includePork !== undefined && (
                            <div className="mt-1.5 flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => updateOrderItem(o.id, { includePork: true })}
                                className={`flex-1 cursor-pointer rounded-full py-0.5 text-[10px] font-medium ${
                                  o.includePork
                                    ? 'bg-white/20 text-[#faf3e8]'
                                    : 'bg-white/[0.04] text-[#faf3e8]/45'
                                }`}
                              >
                                With Pork
                              </button>
                              <button
                                type="button"
                                onClick={() => updateOrderItem(o.id, { includePork: false })}
                                className={`flex-1 cursor-pointer rounded-full py-0.5 text-[10px] font-medium ${
                                  !o.includePork
                                    ? 'bg-[#4ade80]/25 text-[#4ade80]'
                                    : 'bg-white/[0.04] text-[#faf3e8]/45'
                                }`}
                              >
                                No Pork (Beef)
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setOrderFinished(true);
                      setOrderNumber(Math.floor(20 + Math.random() * 75));
                    }}
                    className="mt-4 flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-full bg-[#e86f42] py-2.5 text-xs font-semibold text-[#1a1210] hover:opacity-90"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    I&apos;m Done · ${orderTotal.toFixed(2)}
                  </button>
                </div>
              </aside>
            )}
          </>
        )}
      </main>

      {/* Brought-Forward Visual Ingredient Spotlight Modal (Yes / No Decision) */}
      {inspectedDish && !orderFinished && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="spotlight-dish-title"
          onClick={() => setInspectedDishId(null)}
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4 pb-24 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="burger-card w-full max-w-xl rounded-3xl border border-[#e86f42]/35 bg-[#221612] p-6 shadow-[0_32px_90px_rgba(0,0,0,0.75)]"
          >
            {/* Dish Hero Header */}
            <div className="flex items-center gap-4">
              <img
                src={inspectedDish.image}
                alt={inspectedDish.name}
                className="burger-photo-blend h-24 w-24 shrink-0 object-contain sm:h-28 sm:w-28"
                draggable={false}
              />
              <div className="min-w-0 flex-1">
                <div className="text-[11px] font-semibold tracking-wider text-[#e86f42] uppercase">
                  Visual Ingredient &amp; Allergy Breakdown
                </div>
                <h2 id="spotlight-dish-title" className="font-display text-2xl font-semibold text-[#faf3e8]">
                  {inspectedDish.name}
                </h2>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#faf3e8]/60">
                  <span className="font-mono-tech text-[#f0b443]">${inspectedDish.price.toFixed(2)}</span>
                  <span>·</span>
                  <span className="inline-flex items-center gap-0.5">
                    <Flame className="h-3 w-3 text-[#e86f42]" aria-hidden="true" />
                    {inspectedDish.spice}
                  </span>
                  <span>·</span>
                  <span>{inspectedDish.calories} cal</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setInspectedDishId(null)}
                aria-label="Close ingredient breakdown"
                className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full bg-white/[0.06] text-[#faf3e8]/70 hover:text-[#faf3e8]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {/* Visual Ingredient Grid (Icon + Label + Allergen Alert) */}
            <div className="mt-5">
              <div className="mb-2 text-[11px] font-semibold tracking-wide text-[#faf3e8]/55 uppercase">
                Every Ingredient Inside
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {inspectedDish.ingredients.map((ing) => {
                  const vis = getIngredientVisual(ing);
                  return (
                    <div
                      key={ing}
                      className={`flex items-center gap-2.5 rounded-xl border p-2.5 ${
                        vis.alert
                          ? 'border-red-400/35 bg-red-500/12'
                          : 'border-orange-200/10 bg-black/25'
                      }`}
                    >
                      <span className="text-xl leading-none" aria-hidden="true">
                        {vis.icon}
                      </span>
                      <div className="min-w-0">
                        <div className="truncate text-[11.5px] font-medium text-[#faf3e8]/90">
                          {ing}
                        </div>
                        {vis.alert && (
                          <div className="text-[9.5px] font-semibold text-red-300 uppercase">
                            ⚠ {vis.alert}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Dietary & Religious Tags */}
            <div className="mt-4 flex flex-wrap gap-1.5">
              {inspectedDish.dietaryTags.map((tag) => (
                <span
                  key={tag}
                  className="rounded-full border border-[#4ade80]/25 bg-[#4ade80]/10 px-2.5 py-0.5 text-[10.5px] font-medium text-[#4ade80]"
                >
                  ✓ {tag}
                </span>
              ))}
              {!inspectedDish.isKosher && (
                <span className="rounded-full border border-amber-400/35 bg-amber-500/15 px-2.5 py-0.5 text-[10.5px] font-medium text-amber-200">
                  Not Kosher
                </span>
              )}
            </div>

            <p className="mt-3 text-xs text-[#faf3e8]/60">{inspectedDish.chefNote}</p>

            {/* Yes / No Decision Bar + Guest Selector */}
            <div className="mt-5 flex flex-wrap items-center gap-2.5 border-t border-orange-200/10 pt-4">
              {guests.length > 0 && (
                <select
                  aria-label="Choose who this dish is for"
                  value={spotlightAssignee}
                  onChange={(e) => setSpotlightAssignee(e.target.value)}
                  className="rounded-full border border-orange-200/15 bg-black/35 px-3 py-2 text-xs text-[#f0b443] focus:outline-none"
                >
                  {assigneeOptions.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      For: {opt.label}
                    </option>
                  ))}
                </select>
              )}

              <button
                type="button"
                onClick={() => setInspectedDishId(null)}
                className="flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-full border border-orange-200/15 bg-white/[0.04] py-2.5 text-xs font-semibold text-[#faf3e8]/80 hover:bg-white/[0.08]"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                No, Skip This
              </button>

              <button
                type="button"
                onClick={() => {
                  addDish(inspectedDish.id, spotlightAssignee);
                  setInspectedDishId(null);
                }}
                className="flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-full bg-[#e86f42] py-2.5 text-xs font-semibold text-[#1a1210] hover:opacity-90"
              >
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                Yes, Add to Order
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bottom Floating Voice Bar (always above Ingredient Spotlight modal) */}
      <footer className="sticky bottom-0 z-50 pb-6 pt-2">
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
            <div className="mb-2 flex items-center justify-center gap-2 text-xs text-[#faf3e8]/65">
              <span className="rounded-full border border-[#e86f42]/35 bg-[#e86f42]/15 px-2.5 py-0.5 text-[11px] font-medium text-[#f0b443]">
                {MEXICAN_DEMOS[activeDemo].flag} {MEXICAN_DEMOS[activeDemo].label}
              </span>
              <span className="truncate italic text-[#faf3e8]/55">“{activeGloss}”</span>
            </div>
          )}
          <div className="relative flex h-[64px] items-center gap-3 rounded-full border border-orange-200/14 bg-[#241814]/92 px-5 shadow-[0_14px_44px_rgba(0,0,0,0.5)]">
            <button
              type="button"
              onClick={() => setTypingMode((v) => !v)}
              aria-label="Toggle keyboard input"
              className={`flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full border transition-colors ${
                typingMode
                  ? 'border-[#e86f42]/50 bg-[#e86f42]/15 text-[#e86f42]'
                  : 'border-transparent text-[#faf3e8]/45 hover:bg-white/5 hover:text-[#faf3e8]/85'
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
                  void evaluateDelta(next, cleaned);
                }}
                className="flex min-w-0 flex-1 items-center gap-2"
              >
                <input
                  type="text"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder='Try: "We are 3 adults and 1 kid, one adult does not eat pork"'
                  className="w-full bg-transparent text-[15px] text-[#faf3e8] placeholder:text-[#faf3e8]/35 focus:outline-none"
                />
                <button
                  type="submit"
                  className="shrink-0 cursor-pointer rounded-full bg-[#e86f42]/20 px-3 py-1 text-xs font-medium text-[#f0b443]"
                >
                  Send
                </button>
              </form>
            ) : (
              <div
                ref={scrollRef}
                dir={isSimulating && MEXICAN_DEMOS[activeDemo].rtl ? 'rtl' : 'ltr'}
                className="transcript-mask flex min-w-0 flex-1 items-center overflow-x-hidden whitespace-nowrap text-[16px]"
              >
                <div className="ml-auto flex items-center">
                  {!committedText && !interimText ? (
                    <span className="text-[#faf3e8]/40">
                      {connectionState === 'connecting'
                        ? 'Connecting…'
                        : active
                          ? 'Listening…'
                          : 'Tap the mic to speak…'}
                    </span>
                  ) : (
                    <>
                      <span className="text-[#faf3e8]/92">{committedText}</span>
                      {interimText && <span className="ml-1.5 text-[#faf3e8]/50">{interimText}</span>}
                      {active && (
                        <span
                          aria-hidden="true"
                          className="live-caret ml-0.5 inline-block h-[18px] w-[2px] rounded-full bg-[#e86f42]"
                        />
                      )}
                    </>
                  )}
                </div>
              </div>
            )}

            <div className="font-mono-tech flex shrink-0 items-center gap-1.5 pl-2 text-[12px] text-[#faf3e8]/45">
              {isEvaluating && (
                <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-[#f0b443] animate-pulse" />
              )}
              <span>{latencyMs !== null ? `${latencyMs} ms` : '— ms'}</span>
            </div>

            <button
              type="button"
              onClick={() => (isListening ? stopListening() : void startListening())}
              aria-label={isListening ? 'Stop voice ordering' : 'Start voice ordering'}
              className={`flex h-[46px] w-[46px] shrink-0 cursor-pointer items-center justify-center rounded-full transition-all ${
                active
                  ? 'bg-[#faf3e8] text-[#1a1210] ring-4 ring-[#e86f42]/35'
                  : 'bg-[#faf3e8]/90 text-[#1a1210] hover:bg-[#faf3e8]'
              }`}
            >
              <span className="flex items-center gap-[3px]" aria-hidden="true">
                {barMultipliers.map((mult, i) => {
                  const h = active ? Math.round(8 + mult * baseEnergy * 16) : Math.round(7 + mult * 7);
                  return (
                    <span
                      key={i}
                      style={{ height: `${h}px` }}
                      className="w-[2.5px] rounded-full bg-[#1a1210] transition-[height] duration-75"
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
