import { useEffect, useRef, useState } from 'react';
import { Keyboard } from 'lucide-react';
import { MULTILINGUAL_DEMOS, type DemoLanguage } from '../../shared/menu';
import type { GeminiLiveModel, RealtimeConnectionState } from '../hooks/useVoiceOrdering';

interface VoiceBarProps {
  committedText: string;
  interimText: string;
  isListening: boolean;
  connectionState: RealtimeConnectionState;
  isSimulating: boolean;
  isEvaluating: boolean;
  latencyMs: number | null;
  micLevel: number;
  sttModel: GeminiLiveModel;
  voiceError: string | null;
  activeDemoLang: DemoLanguage;
  activeGloss: string | null;
  onToggleListening: () => void;
  onManualSubmit: (text: string) => void;
}

export function VoiceBar({
  committedText,
  interimText,
  isListening,
  connectionState,
  isSimulating,
  isEvaluating,
  latencyMs,
  micLevel,
  sttModel: _sttModel,
  voiceError,
  activeDemoLang,
  activeGloss,
  onToggleListening,
  onManualSubmit,
}: VoiceBarProps) {
  const [typingMode, setTypingMode] = useState(false);
  const [draft, setDraft] = useState('');
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const active = isListening || isSimulating;

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollLeft = scrollRef.current.scrollWidth;
    }
  }, [committedText, interimText]);

  useEffect(() => {
    if (typingMode) {
      inputRef.current?.focus();
    }
  }, [typingMode]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = draft.trim();
    if (!cleaned) return;
    onManualSubmit(cleaned);
    setDraft('');
  };

  const barMultipliers = [0.55, 0.9, 1.0, 0.85, 0.5];
  const baseEnergy = isSimulating ? 0.55 : isListening ? Math.max(0.22, micLevel) : 0.14;

  const demoMeta = MULTILINGUAL_DEMOS[activeDemoLang];
  const isRtl = isSimulating && Boolean(demoMeta.rtl);

  return (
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
        <div className="mb-2 flex items-center justify-center gap-2 text-xs text-[#f6f0e6]/65">
          <span className="rounded-full border border-[#e5a438]/35 bg-[#e5a438]/12 px-2.5 py-0.5 text-[11px] font-medium text-[#e5a438]">
            {demoMeta.flag} {demoMeta.nativeLabel} → English Kiosk
          </span>
          <span className="truncate italic text-[#f6f0e6]/55">“{activeGloss}”</span>
        </div>
      )}
      <div
        className={`relative flex h-[64px] items-center gap-3 rounded-full border px-5 transition-colors duration-200 ${
          active
            ? 'border-[#f6f0e6]/18 bg-[#1e1a17]/95 shadow-[0_14px_44px_rgba(0,0,0,0.55)]'
            : 'border-[#f6f0e6]/10 bg-[#1a1614]/88 shadow-[0_10px_32px_rgba(0,0,0,0.4)]'
        }`}
      >
        {/* Toggle keyboard input mode */}
        <button
          type="button"
          onClick={() => setTypingMode((v) => !v)}
          aria-label={typingMode ? 'Switch to live transcript view' : 'Type an order instead of speaking'}
          aria-pressed={typingMode}
          className={`flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full border transition-colors ${
            typingMode
              ? 'border-[#e5a438]/50 bg-[#e5a438]/15 text-[#e5a438]'
              : 'border-transparent text-[#f6f0e6]/45 hover:bg-white/5 hover:text-[#f6f0e6]/80'
          }`}
        >
          <Keyboard className="h-4 w-4" aria-hidden="true" />
        </button>

        {/* Transcript stream OR manual input */}
        {typingMode ? (
          <form onSubmit={handleSubmit} className="flex min-w-0 flex-1 items-center gap-2">
            <label htmlFor="manual-order-input" className="visually-hidden">
              Type a burger order
            </label>
            <input
              ref={inputRef}
              id="manual-order-input"
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder='Try: "Classic smash triple with cheddar, no pickles, add bacon"'
              className="w-full bg-transparent text-[15px] text-[#f6f0e6] placeholder:text-[#f6f0e6]/35 focus:outline-none"
            />
            <button
              type="submit"
              className="shrink-0 cursor-pointer rounded-full bg-[#e5a438]/20 px-3 py-1 text-xs font-medium text-[#e5a438] transition-colors hover:bg-[#e5a438]/30"
            >
              Send
            </button>
          </form>
        ) : (
          <div
            ref={scrollRef}
            dir={isRtl ? 'rtl' : 'ltr'}
            className="transcript-mask flex min-w-0 flex-1 items-center overflow-x-hidden whitespace-nowrap text-[16px] tracking-[-0.01em]"
          >
            <div className="ml-auto flex items-center">
              {!committedText && !interimText ? (
                <span className="text-[#f6f0e6]/38">
                  {connectionState === 'connecting'
                    ? 'Connecting…'
                    : active
                      ? 'Listening… speak in English, Italian, Arabic, or Korean'
                      : 'Tap the mic to speak…'}
                </span>
              ) : (
                <>
                  <span className="text-[#f6f0e6]/92">{committedText}</span>
                  {interimText && (
                    <span className="ml-1.5 text-[#f6f0e6]/48">{interimText}</span>
                  )}
                  {active && (
                    <span
                      aria-hidden="true"
                      className="live-caret ml-0.5 inline-block h-[18px] w-[2px] rounded-full bg-[#4ade80]"
                    />
                  )}
                </>
              )}
            </div>
          </div>
        )}

        {/* Latency readout */}
        <div
          className="font-mono-tech flex shrink-0 items-center gap-1.5 pl-2 text-[12px] text-[#f6f0e6]/45"
          aria-label={latencyMs !== null ? `Last Jev decision latency ${latencyMs} milliseconds` : 'Latency'}
        >
          {isEvaluating && (
            <span
              aria-hidden="true"
              className="h-1.5 w-1.5 rounded-full bg-[#e5a438] animate-pulse"
            />
          )}
          <span>{latencyMs !== null ? `${latencyMs} ms` : '— ms'}</span>
        </div>

        {/* Circular waveform mic button */}
        <button
          type="button"
          onClick={onToggleListening}
          aria-label={isListening ? 'Stop voice ordering' : 'Start Gemini Live voice ordering'}
          aria-pressed={isListening}
          className={`relative flex h-[46px] w-[46px] shrink-0 cursor-pointer items-center justify-center rounded-full transition-all duration-200 ${
            active
              ? 'bg-[#f6f0e6] text-[#161311] ring-4 ring-[#4ade80]/30'
              : 'bg-[#f6f0e6]/90 text-[#161311] hover:bg-[#f6f0e6]'
          }`}
        >
          <span className="flex items-center gap-[3px]" aria-hidden="true">
            {barMultipliers.map((mult, i) => {
              const heightPx = active
                ? Math.round(8 + mult * baseEnergy * 16)
                : Math.round(7 + mult * 7);
              return (
                <span
                  key={i}
                  style={{ height: `${heightPx}px` }}
                  className="w-[2.5px] rounded-full bg-[#161311] transition-[height] duration-75"
                />
              );
            })}
          </span>
        </button>
      </div>
    </div>
  );
}
