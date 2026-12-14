import { useCallback, useEffect, useRef, useState } from 'react';
import type { JevTrace } from '../../server/menuJev';
import type { DecideResponse } from '../../server/decide';
import { itemById, type Demo, type MenuFile } from '../../shared/menuFile';
import { applyIntent, emptyIntent, emptyTable, SHARED_TABLE, type Guest, type TableState } from '../../shared/order';

export type RealtimeConnectionState = 'idle' | 'connecting' | 'connected';
export type MenuVoice = ReturnType<typeof useMenuVoice>;

let activeAudio: HTMLAudioElement | null = null;

function stopActiveAudio() {
  activeAudio?.pause();
  activeAudio = null;
  window.speechSynthesis?.cancel();
}

async function fetchSpeech(text: string, voiceName: string, ttsStyle?: string): Promise<{ url: string | null; error?: string }> {
  try {
    const response = await fetch('/api/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, voiceName, ttsStyle }),
    });
    if (!response.ok) {
      const data = (await response.json().catch(() => ({}))) as { error?: string };
      return { url: null, error: data.error || `Gemini TTS error (${response.status})` };
    }
    return { url: URL.createObjectURL(await response.blob()) };
  } catch (error) {
    return { url: null, error: (error as Error).message };
  }
}

function playSynced(url: string): { audio: HTMLAudioElement; started: Promise<number>; ended: Promise<void> } {
  const audio = new Audio(url);
  activeAudio = audio;
  let resolveStart!: (ms: number) => void;
  let resolveEnd!: () => void;
  let startDone = false;
  let endDone = false;
  const started = new Promise<number>((r) => (resolveStart = r));
  const ended = new Promise<void>((r) => (resolveEnd = r));
  const start = () => {
    if (startDone) return;
    startDone = true;
    resolveStart(Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration * 1000 : 1800);
  };
  const end = () => {
    start();
    if (endDone) return;
    endDone = true;
    URL.revokeObjectURL(url);
    if (activeAudio === audio) activeAudio = null;
    resolveEnd();
  };
  audio.onplaying = start;
  audio.onended = end;
  audio.onerror = end;
  audio.play().catch(end);
  return { audio, started, ended };
}

function downsampleToPcm16k(input: Float32Array, inputRate: number): Int16Array {
  const ratio = inputRate / 16000;
  const out = new Int16Array(Math.floor(input.length / ratio));
  for (let i = 0; i < out.length; i++) {
    const start = Math.floor(i * ratio);
    const end = Math.min(input.length, Math.floor((i + 1) * ratio));
    let sum = 0;
    for (let j = start; j < end; j++) sum += input[j];
    const s = Math.max(-1, Math.min(1, end > start ? sum / (end - start) : input[start] || 0));
    out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  return out;
}

function playChime(kind: 'add' | 'update' | 'remove') {
  try {
    const ctx = new AudioContext();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const now = ctx.currentTime;
    const [from, to] = kind === 'add' ? [520, 680] : kind === 'remove' ? [420, 280] : [600, 740];
    osc.type = 'sine';
    osc.frequency.setValueAtTime(from, now);
    osc.frequency.exponentialRampToValueAtTime(to, now + 0.08);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.045, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.12);
    osc.onended = () => void ctx.close();
  } catch {
    // Browsers may block audio before the first tap
  }
}

function count(state: TableState): number {
  return state.order.reduce((n, l) => n + l.quantity, 0);
}

/** Holds a table's order and runs every way a guest can change it: voice, typing, scripted demos, and taps */
export function useMenuVoice(menu: MenuFile) {
  const staffVoice = menu.demos?.find((d) => d.staffVoice)?.staffVoice ?? 'Aoede';
  const [table, setTableState] = useState<TableState>(emptyTable);
  const [orderNumber, setOrderNumber] = useState(() => Math.floor(40 + Math.random() * 55));
  const [committedText, setCommittedText] = useState('');
  const [interimText, setInterimText] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [connectionState, setConnectionState] = useState<RealtimeConnectionState>('idle');
  const [isSimulating, setIsSimulating] = useState(false);
  const [isEvaluating, setIsEvaluating] = useState(false);
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [mode, setMode] = useState<'jev' | 'local'>('local');
  const [model, setModel] = useState('local-menu-matching');
  const [hasGeminiKey, setHasGeminiKey] = useState(true);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [activeDemoId, setActiveDemoId] = useState<string | null>(menu.demos?.[0]?.id ?? null);
  const [activeGloss, setActiveGloss] = useState<string | null>(null);
  const [staffMessage, setStaffMessage] = useState<string | null>(menu.restaurant.greeting ?? null);
  const [reply, setReply] = useState<string | null>(null);
  const [staffSpeaking, setStaffSpeaking] = useState(false);
  const [lastTrace, setLastTrace] = useState<JevTrace | null>(null);
  const [totalCalls, setTotalCalls] = useState(0);
  const [totalCostUsd, setTotalCostUsd] = useState(0);
  const [micLevel, setMicLevel] = useState(0);
  const [announcement, setAnnouncement] = useState('');

  const tableRef = useRef(table);
  const consumedRef = useRef(0);
  const transcriptRef = useRef('');
  const wsRef = useRef<WebSocket | null>(null);
  const listeningRef = useRef(false);
  const soundRef = useRef(true);
  const simulatingRef = useRef(false);
  const debounceRef = useRef<number | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const demoAbortRef = useRef(false);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    soundRef.current = soundEnabled;
  }, [soundEnabled]);

  useEffect(() => {
    fetch('/api/health')
      .then((r) => r.json())
      .then((data: { hasEnvKey?: boolean; hasGeminiKey?: boolean; model?: string }) => {
        if (data.hasEnvKey) {
          setMode('jev');
          setModel(data.model || 'jev-latest');
        }
        setHasGeminiKey(Boolean(data.hasGeminiKey));
      })
      .catch(() => {});
  }, []);

  const setTable = useCallback((next: TableState) => {
    tableRef.current = next;
    setTableState(next);
  }, []);

  const clearFlashLater = useCallback(() => {
    window.setTimeout(() => {
      const current = tableRef.current;
      if (!current.order.some((l) => l.flash)) return;
      setTable({ ...current, order: current.order.map((l) => (l.flash ? { ...l, flash: undefined } : l)) });
    }, 1800);
  }, [setTable]);

  const commit = useCallback(
    (next: TableState, summary: string | null) => {
      const before = tableRef.current;
      if (next.stage === 'sent' && before.stage !== 'sent') setOrderNumber(Math.floor(40 + Math.random() * 55));
      setTable(next);
      if (summary) setAnnouncement(summary);
      if (soundRef.current) {
        const delta = count(next) - count(before);
        playChime(delta > 0 ? 'add' : delta < 0 ? 'remove' : 'update');
      }
      clearFlashLater();
    },
    [clearFlashLater, setTable],
  );

  const stopListening = useCallback(() => {
    listeningRef.current = false;
    setIsListening(false);
    setConnectionState('idle');
    wsRef.current?.close();
    wsRef.current = null;
    if (processorRef.current) {
      processorRef.current.disconnect();
      processorRef.current.onaudioprocess = null;
      processorRef.current = null;
    }
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    void audioCtxRef.current?.close();
    audioCtxRef.current = null;
    setMicLevel(0);
  }, []);

  const speakStaff = useCallback(
    async (text: string) => {
      setStaffMessage(text);
      if (!soundRef.current || !menu.restaurant.staffLabel) return;
      const style = menu.demos?.find((d) => d.staffStyle)?.staffStyle ?? 'Speak warmly like friendly restaurant staff';
      const { url } = await fetchSpeech(text, staffVoice, style);
      if (!url) return;
      setStaffSpeaking(true);
      await playSynced(url).ended;
      setStaffSpeaking(false);
    },
    [menu, staffVoice],
  );

  const evaluate = useCallback(
    async (transcript: string, delta: string) => {
      const speech = delta.trim();
      if (speech.length < 2) return;
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      setIsEvaluating(true);
      const started = performance.now();
      try {
        const response = await fetch('/api/decide', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({ delta: speech, state: tableRef.current }),
        });
        if (!response.ok) return;
        const data = (await response.json()) as DecideResponse;
        setLatencyMs(Math.max(data.latencyMs, Math.round(performance.now() - started)));
        setMode(data.mode);
        setModel(data.model);
        setLastTrace(data.trace);
        setTotalCalls((c) => c + 1);
        setTotalCostUsd((c) => c + data.estimatedCostUsd);
        if (!data.changed) return;
        consumedRef.current = transcript.length;
        commit(data.state, data.summary);
        if (data.reply) {
          setReply(data.reply);
          if (!simulatingRef.current) void speakStaff(data.reply);
        }
        if (data.state.stage === 'sent' && listeningRef.current) stopListening();
      } catch (error) {
        if ((error as Error).name !== 'AbortError') console.error('[decide]', error);
      } finally {
        if (abortRef.current === controller) setIsEvaluating(false);
      }
    },
    [commit, speakStaff, stopListening],
  );

  const scheduleEvaluation = useCallback(
    (fullText: string) => {
      if (debounceRef.current) window.clearTimeout(debounceRef.current);
      const delta = fullText.slice(consumedRef.current).trim();
      if (delta.length < 2) return;
      debounceRef.current = window.setTimeout(() => void evaluate(fullText, delta), 260);
    },
    [evaluate],
  );

  const startListening = useCallback(async () => {
    if (!hasGeminiKey) {
      setVoiceError('Voice is not set up for this menu yet.');
      return;
    }
    setVoiceError(null);
    setConnectionState('connecting');
    demoAbortRef.current = true;
    simulatingRef.current = false;
    setIsSimulating(false);
    stopActiveAudio();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      streamRef.current = stream;
      const ws = new WebSocket(`${window.location.protocol === 'https:' ? 'wss:' : 'ws:'}//${window.location.host}/ws/transcribe`);
      ws.binaryType = 'arraybuffer';
      wsRef.current = ws;
      let committed = transcriptRef.current;
      let turn = '';
      ws.onmessage = (event) => {
        const message = JSON.parse(event.data as string) as { type: string; delta?: string; message?: string };
        if (message.type === 'ready') setConnectionState('connected');
        else if (message.type === 'delta' && message.delta) {
          turn += message.delta;
          setCommittedText(committed);
          setInterimText(turn.trim());
          scheduleEvaluation(`${committed} ${turn}`.trim());
        } else if (message.type === 'turn_complete' && turn.trim()) {
          committed = `${committed} ${turn.trim()}`.trim();
          turn = '';
          transcriptRef.current = committed;
          setCommittedText(committed);
          setInterimText('');
          scheduleEvaluation(committed);
        } else if (message.type === 'error') {
          setVoiceError(message.message || 'Gemini Live error');
          stopListening();
        }
      };
      ws.onerror = () => {
        setVoiceError('Could not connect to live voice.');
        stopListening();
      };
      ws.onclose = () => {
        if (listeningRef.current) stopListening();
      };
      const ctx = new AudioContext();
      audioCtxRef.current = ctx;
      if (ctx.state === 'suspended') await ctx.resume();
      const source = ctx.createMediaStreamSource(stream);
      const processor = ctx.createScriptProcessor(4096, 1, 1);
      processorRef.current = processor;
      const mute = ctx.createGain();
      mute.gain.value = 0;
      processor.onaudioprocess = (event) => {
        if (!listeningRef.current) return;
        const input = event.inputBuffer.getChannelData(0);
        let sum = 0;
        for (let i = 0; i < input.length; i++) sum += input[i] * input[i];
        setMicLevel(Math.min(1, Math.sqrt(sum / input.length) * 6));
        if (ws.readyState === WebSocket.OPEN) ws.send(downsampleToPcm16k(input, ctx.sampleRate).buffer);
      };
      source.connect(processor);
      processor.connect(mute);
      mute.connect(ctx.destination);
      listeningRef.current = true;
      setIsListening(true);
    } catch (error) {
      setVoiceError(
        (error as Error).name === 'NotAllowedError'
          ? 'Microphone access was denied. Allow the microphone in your browser settings.'
          : `Mic failed: ${(error as Error).message}`,
      );
      stopListening();
    }
  }, [hasGeminiKey, scheduleEvaluation, stopListening]);

  const toggleListening = useCallback(() => {
    if (listeningRef.current) stopListening();
    else void startListening();
  }, [startListening, stopListening]);

  const submitManualPhrase = useCallback(
    (phrase: string) => {
      setVoiceError(null);
      const next = `${transcriptRef.current} ${phrase}`.trim();
      transcriptRef.current = next;
      setCommittedText(next);
      setInterimText('');
      void evaluate(next, phrase);
    },
    [evaluate],
  );

  const resetConversation = useCallback(() => {
    consumedRef.current = 0;
    transcriptRef.current = '';
    setCommittedText('');
    setInterimText('');
    setReply(null);
    setStaffMessage(menu.restaurant.greeting ?? null);
    setTable(emptyTable());
  }, [menu, setTable]);

  const playDemo = useCallback(
    async (demoId: string) => {
      const demo = menu.demos?.find((d) => d.id === demoId) as Demo | undefined;
      if (!demo) return;
      if (listeningRef.current) stopListening();
      stopActiveAudio();
      setVoiceError(null);
      setActiveDemoId(demoId);
      setActiveGloss(null);
      demoAbortRef.current = false;
      simulatingRef.current = true;
      setIsSimulating(true);
      resetConversation();

      const guestStyle = demo.guestStyle ?? 'Speak naturally like a guest ordering at a restaurant';
      const staffStyle = demo.staffStyle ?? 'Speak warmly like friendly restaurant staff';
      const hasStaff = demo.lines.some((l) => l.speaker === 'staff');
      let evalChain = Promise.resolve();
      let committed = '';

      const streamGuestLines = async (lines: Demo['lines'], audio: HTMLAudioElement | null, durationMs: number) => {
        const weighted = lines.map((line, index) => {
          const words = line.text.split(' ');
          return { line, words, weights: words.map((w) => Math.max(3, w.length) + (w.endsWith(',') ? 4 : 0)), pause: index < lines.length - 1 ? 11 : 2 };
        });
        const total = weighted.reduce((sum, w) => sum + w.weights.reduce((a, b) => a + b, 0) + w.pause, 0);
        let elapsed = 0;
        for (const { line, words, weights, pause } of weighted) {
          if (demoAbortRef.current) return;
          setActiveGloss(line.gloss ?? null);
          let partial = '';
          for (let i = 0; i < words.length; i++) {
            if (demoAbortRef.current) return;
            elapsed += weights[i];
            const target = (elapsed / total) * durationMs;
            if (audio) {
              while (!demoAbortRef.current && !audio.ended && !audio.paused && audio.currentTime * 1000 < target) {
                await new Promise((r) => setTimeout(r, 30));
              }
            } else {
              await new Promise((r) => setTimeout(r, (weights[i] / total) * durationMs));
            }
            partial = partial ? `${partial} ${words[i]}` : words[i];
            setCommittedText(committed);
            setInterimText(partial);
          }
          const combined = `${committed} ${partial}`.trim();
          evalChain = evalChain.then(async () => {
            if (demoAbortRef.current) return;
            await evaluate(combined, combined.slice(consumedRef.current));
          });
          elapsed += pause;
          committed = `${committed} ${line.text}`.trim();
          transcriptRef.current = committed;
          setCommittedText(committed);
          setInterimText('');
        }
      };

      const guessDuration = (lines: Demo['lines']) => lines.reduce((ms, l) => ms + l.text.split(' ').length * 320 + 450, 0);

      if (!hasStaff) {
        let audio: HTMLAudioElement | null = null;
        let duration = guessDuration(demo.lines);
        let ended: Promise<void> = Promise.resolve();
        if (soundRef.current) {
          const { url, error } = await fetchSpeech(demo.lines.map((l) => l.text).join('. '), demo.guestVoice ?? 'Puck', guestStyle);
          if (demoAbortRef.current) return;
          if (url) {
            const playback = playSynced(url);
            audio = playback.audio;
            duration = await playback.started;
            ended = playback.ended;
          } else if (error) setVoiceError(error);
        }
        await streamGuestLines(demo.lines, audio, duration);
        await Promise.all([ended, evalChain]);
      } else {
        const clips = soundRef.current
          ? demo.lines.map((l) =>
              fetchSpeech(l.text, l.speaker === 'staff' ? (demo.staffVoice ?? staffVoice) : (demo.guestVoice ?? 'Puck'), l.speaker === 'staff' ? staffStyle : guestStyle),
            )
          : [];
        for (const [index, line] of demo.lines.entries()) {
          if (demoAbortRef.current) break;
          const clip = soundRef.current ? await clips[index] : { url: null };
          if (clip.error) setVoiceError(clip.error);
          if (line.speaker === 'staff') {
            setStaffMessage(line.text);
            setStaffSpeaking(true);
            if (clip.url) await playSynced(clip.url).ended;
            else await new Promise((r) => setTimeout(r, guessDuration([line])));
            setStaffSpeaking(false);
            continue;
          }
          if (clip.url) {
            const playback = playSynced(clip.url);
            const duration = await playback.started;
            await streamGuestLines([line], playback.audio, duration);
            await playback.ended;
          } else {
            await streamGuestLines([line], null, guessDuration([line]));
          }
          await evalChain;
        }
      }
      await evalChain;
      simulatingRef.current = false;
      setIsSimulating(false);
    },
    [evaluate, menu, resetConversation, staffVoice, stopListening],
  );

  const stopDemo = useCallback(() => {
    demoAbortRef.current = true;
    simulatingRef.current = false;
    setIsSimulating(false);
    setActiveGloss(null);
    stopActiveAudio();
  }, []);

  const change = useCallback(
    (recipe: (state: TableState) => TableState, summary: string) => {
      commit(recipe(tableRef.current), summary);
    },
    [commit],
  );

  const addItem = useCallback(
    (itemId: string) => {
      const applied = applyIntent(menu, tableRef.current, {
        ...emptyIntent(),
        add: [{ itemId, quantity: 1, options: {}, addExtras: [], removeExtras: [], guestIds: [] }],
      });
      commit({ ...applied.state, stage: 'ordering' }, `Added ${itemById(menu, itemId).name}`);
    },
    [commit, menu],
  );

  const changeQuantity = useCallback(
    (lineId: string, delta: number) =>
      change(
        (s) => ({
          ...s,
          focusLineId: lineId,
          order: s.order
            .map((l) => (l.id === lineId ? { ...l, quantity: l.quantity + delta, flash: ['quantity'] } : l))
            .filter((l) => l.quantity > 0),
        }),
        delta > 0 ? 'Added one more' : 'Removed one',
      ),
    [change],
  );

  const setOption = useCallback(
    (lineId: string, groupId: string, choiceId: string) =>
      change(
        (s) => ({
          ...s,
          focusLineId: lineId,
          order: s.order.map((l) => (l.id === lineId ? { ...l, options: { ...l.options, [groupId]: choiceId }, flash: [groupId] } : l)),
        }),
        `Changed ${groupId}`,
      ),
    [change],
  );

  const toggleExtra = useCallback(
    (lineId: string, extraId: string) =>
      change(
        (s) => ({
          ...s,
          focusLineId: lineId,
          order: s.order.map((l) =>
            l.id === lineId
              ? { ...l, extras: l.extras.includes(extraId) ? l.extras.filter((e) => e !== extraId) : [...l.extras, extraId], flash: [`extra:${extraId}`] }
              : l,
          ),
        }),
        `Changed ${extraId}`,
      ),
    [change],
  );

  const removeLine = useCallback((lineId: string) => change((s) => ({ ...s, order: s.order.filter((l) => l.id !== lineId) }), 'Removed'), [change]);

  const toggleRule = useCallback(
    (rule: string) => change((s) => ({ ...s, rules: s.rules.includes(rule) ? s.rules.filter((r) => r !== rule) : [...s.rules, rule] }), `Filter ${rule}`),
    [change],
  );

  const toggleAvoid = useCallback(
    (allergen: string) =>
      change((s) => ({ ...s, avoid: s.avoid.includes(allergen) ? s.avoid.filter((a) => a !== allergen) : [...s.avoid, allergen] }), `Avoid ${allergen}`),
    [change],
  );

  const addGuest = useCallback(
    (kind: Guest['kind']) =>
      change((s) => {
        const n = s.guests.filter((g) => g.kind === kind).length + 1;
        const guest: Guest = { id: `${kind}_${n}`, label: `${kind === 'adult' ? 'Adult' : 'Kid'} ${n}`, kind, rules: [], avoid: [] };
        return { ...s, guests: [...s.guests, guest], activeGuestId: guest.id };
      }, `Added a ${kind}`),
    [change],
  );

  const assignLine = useCallback(
    (lineId: string, guestId: string) =>
      change((s) => ({ ...s, focusLineId: lineId, order: s.order.map((l) => (l.id === lineId ? { ...l, guestId } : l)) }), 'Moved dish'),
    [change],
  );

  const setActiveGuest = useCallback(
    (guestId: string) => change((s) => ({ ...s, activeGuestId: s.guests.some((g) => g.id === guestId) ? guestId : SHARED_TABLE }), 'Switched guest'),
    [change],
  );

  const inspect = useCallback((itemId: string | null) => change((s) => ({ ...s, inspectedItemId: itemId }), itemId ? 'Showing ingredients' : 'Closed'), [change]);

  const finishOrder = useCallback(() => {
    if (tableRef.current.order.length === 0) return;
    if (listeningRef.current) stopListening();
    change((s) => ({ ...s, stage: 'sent', inspectedItemId: null }), 'Order ready for your server');
    void speakStaff('Perfect, your order is ready. Show it to your server and they will take it from here.');
  }, [change, speakStaff, stopListening]);

  const clearOrder = useCallback(() => {
    stopDemo();
    resetConversation();
    setAnnouncement('Order cleared');
  }, [resetConversation, stopDemo]);

  useEffect(
    () => () => {
      demoAbortRef.current = true;
      stopActiveAudio();
      stopListening();
    },
    [stopListening],
  );

  return {
    menu,
    table,
    orderNumber,
    committedText,
    interimText,
    isListening,
    connectionState,
    isSimulating,
    isEvaluating,
    latencyMs,
    mode,
    model,
    hasGeminiKey,
    voiceError,
    soundEnabled,
    setSoundEnabled,
    activeDemoId,
    activeGloss,
    staffMessage,
    staffSpeaking,
    reply,
    lastTrace,
    totalCalls,
    totalCostUsd,
    micLevel,
    announcement,
    toggleListening,
    submitManualPhrase,
    playDemo,
    stopDemo,
    addItem,
    changeQuantity,
    setOption,
    toggleExtra,
    removeLine,
    toggleRule,
    toggleAvoid,
    addGuest,
    setActiveGuest,
    assignLine,
    inspect,
    finishOrder,
    clearOrder,
  };
}
