import { useEffect, useRef, useState } from 'react';
import { Check, KeyRound, Loader2, Play, Sparkles, Volume2, X } from 'lucide-react';
import {
  DEMO_LANGUAGE_ORDER,
  GEMINI_TTS_VOICES,
  MULTILINGUAL_DEMOS,
  type DemoLanguage,
  type JevDecisionTrace,
} from '../../shared/menu';
import type { GeminiLiveModel } from '../hooks/useVoiceOrdering';

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  apiKey: string;
  onSaveApiKey: (key: string) => void;
  geminiKey: string;
  onSaveGeminiKey: (key: string) => void;
  sttModel: GeminiLiveModel;
  onChangeSttModel: (model: GeminiLiveModel) => void;
  mode: 'jev' | 'local';
  model: string;
  hasEnvKey: boolean;
  hasEnvGeminiKey: boolean;
  previewingLang: DemoLanguage | null;
  selectedVoices: Record<DemoLanguage, string>;
  onSelectVoice: (lang: DemoLanguage, voiceName: string) => void;
  onPreviewVoice: (lang: DemoLanguage, voiceName?: string) => void;
  lastTrace: JevDecisionTrace | null;
  totalCalls: number;
  totalCostUsd: number;
}

const GEMINI_LIVE_MODELS: Array<{ id: GeminiLiveModel; label: string; note: string }> = [
  {
    id: 'gemini-2.5-flash-native-audio-preview-12-2025',
    label: 'gemini-2.5-flash-native-audio',
    note: 'Default · Stable Preview',
  },
  {
    id: 'gemini-3.1-flash-live-preview',
    label: 'gemini-3.1-flash-live-preview',
    note: 'Latest · Multilingual Live',
  },
];

export function SettingsModal({
  open,
  onClose,
  apiKey,
  onSaveApiKey,
  geminiKey,
  onSaveGeminiKey,
  sttModel,
  onChangeSttModel,
  mode,
  model,
  hasEnvKey,
  hasEnvGeminiKey,
  previewingLang,
  selectedVoices,
  onSelectVoice,
  onPreviewVoice,
  lastTrace,
  totalCalls,
  totalCostUsd,
}: SettingsModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [inputKey, setInputKey] = useState(apiKey);
  const [inputGeminiKey, setInputGeminiKey] = useState(geminiKey);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    setInputKey(apiKey);
  }, [apiKey]);

  useEffect(() => {
    setInputGeminiKey(geminiKey);
  }, [geminiKey]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveGeminiKey(inputGeminiKey.trim());
    onSaveApiKey(inputKey.trim());
    setSaved(true);
    setTimeout(() => {
      setSaved(false);
      onClose();
    }, 650);
  };

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === dialogRef.current) onClose();
      }}
      aria-labelledby="jev-settings-title"
      className="kiosk-dialog"
    >
      <div className="p-6">
        <div className="mb-5 flex items-start justify-between gap-4">
          <div>
            <h2
              id="jev-settings-title"
              className="flex items-center gap-2 text-lg font-semibold text-[#f6f0e6]"
            >
              <Sparkles className="h-4 w-4 text-[#e5a438]" aria-hidden="true" />
              Gemini Live + Jev Settings
            </h2>
            <p className="mt-1 text-xs text-[#f6f0e6]/55">
              Voice streams live to Google Gemini Live API (16 kHz PCM); order decisions run via{' '}
              <code className="font-mono-tech text-[#f6f0e6]/80">@typesafe-ai/sdk</code>.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-[#f6f0e6]/55 hover:bg-white/10 hover:text-[#f6f0e6]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Status summary */}
        <div className="mb-5 grid grid-cols-3 gap-2.5">
          <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
            <div className="text-[11px] text-[#f6f0e6]/45">Decision Engine</div>
            <div className="mt-1 flex items-center gap-1.5 text-xs font-medium text-[#f6f0e6]">
              <span
                className={`h-2 w-2 rounded-full ${
                  mode === 'jev' ? 'bg-[#4ade80]' : 'bg-[#e5a438]'
                }`}
              />
              {mode === 'jev' ? 'Live Jev' : 'Local Demo'}
            </div>
            <div className="font-mono-tech mt-0.5 truncate text-[10px] text-[#f6f0e6]/40">
              {model}
            </div>
          </div>

          <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
            <div className="text-[11px] text-[#f6f0e6]/45">Decisions</div>
            <div className="font-mono-tech mt-1 text-sm font-semibold text-[#f6f0e6]">
              {totalCalls}
            </div>
            <div className="text-[10px] text-[#f6f0e6]/40">parallel ticks</div>
          </div>

          <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
            <div className="text-[11px] text-[#f6f0e6]/45">Est. Jev Cost</div>
            <div className="font-mono-tech mt-1 text-sm font-semibold text-[#f6f0e6]">
              ${totalCostUsd.toFixed(4)}
            </div>
            <div className="text-[10px] text-[#f6f0e6]/40">~$0.0015 / tick</div>
          </div>
        </div>

        {/* Keys & Model form */}
        <form onSubmit={handleSave} className="mb-5 space-y-4">
          {/* Gemini Live model selector */}
          <div>
            <span className="mb-1.5 block text-xs font-medium text-[#f6f0e6]/80">
              Gemini Live Audio Model
            </span>
            <div className="grid grid-cols-2 gap-2">
              {GEMINI_LIVE_MODELS.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onChangeSttModel(m.id)}
                  className={`cursor-pointer rounded-xl border px-3 py-2 text-left transition-colors ${
                    sttModel === m.id
                      ? 'border-[#e5a438]/60 bg-[#e5a438]/12 text-[#f6f0e6]'
                      : 'border-white/10 bg-white/[0.02] text-[#f6f0e6]/55 hover:border-white/20'
                  }`}
                >
                  <div className="font-mono-tech truncate text-[10.5px] font-medium">
                    {m.label}
                  </div>
                  <div className="mt-0.5 text-[10px] text-[#f6f0e6]/45">{m.note}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Gemini API Key */}
          <div>
            <label
              htmlFor="gemini-api-key"
              className="mb-1 flex items-center gap-1.5 text-xs font-medium text-[#f6f0e6]/80"
            >
              <KeyRound className="h-3.5 w-3.5 text-[#e5a438]" aria-hidden="true" />
              GEMINI_API_KEY
              {hasEnvGeminiKey && !inputGeminiKey && (
                <span className="ml-auto rounded-full bg-[#4ade80]/15 px-2 py-0.5 text-[10px] text-[#4ade80]">
                  Loaded from .env
                </span>
              )}
            </label>
            <input
              id="gemini-api-key"
              type="password"
              value={inputGeminiKey}
              onChange={(e) => setInputGeminiKey(e.target.value)}
              placeholder="AIzaSy..."
              autoComplete="off"
              className="font-mono-tech w-full rounded-xl border border-white/12 bg-black/30 px-3 py-2 text-xs text-[#f6f0e6] placeholder:text-[#f6f0e6]/25 focus:border-[#e5a438]/60 focus:outline-none"
            />
          </div>

          {/* TypeSafe API Key */}
          <div>
            <label
              htmlFor="typesafe-api-key"
              className="mb-1 flex items-center gap-1.5 text-xs font-medium text-[#f6f0e6]/80"
            >
              <KeyRound className="h-3.5 w-3.5 text-[#e5a438]" aria-hidden="true" />
              TYPESAFE_API_KEY
              <span className="text-[10px] font-normal text-[#f6f0e6]/40">(optional)</span>
              {hasEnvKey && !inputKey && (
                <span className="ml-auto rounded-full bg-[#4ade80]/15 px-2 py-0.5 text-[10px] text-[#4ade80]">
                  Loaded from .env
                </span>
              )}
            </label>
            <input
              id="typesafe-api-key"
              type="password"
              value={inputKey}
              onChange={(e) => setInputKey(e.target.value)}
              placeholder="ts_... (leave blank for Local Calibrated Demo)"
              autoComplete="off"
              className="font-mono-tech w-full rounded-xl border border-white/12 bg-black/30 px-3 py-2 text-xs text-[#f6f0e6] placeholder:text-[#f6f0e6]/25 focus:border-[#e5a438]/60 focus:outline-none"
            />
          </div>

          <button
            type="submit"
            className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#f6f0e6] px-4 py-2.5 text-xs font-semibold text-[#161311] transition-opacity hover:opacity-90"
          >
            {saved ? (
              <>
                <Check className="h-3.5 w-3.5" aria-hidden="true" /> Saved
              </>
            ) : (
              'Save Keys & Close'
            )}
          </button>
        </form>

        {/* Google Gemini Lifelike Voices Picker (English / Italian / Saudi / Korean) */}
        <div className="mb-5 rounded-xl border border-white/10 bg-white/[0.02] p-3.5">
          <div className="mb-2.5 flex items-center justify-between gap-2 text-xs font-medium text-[#f6f0e6]/85">
            <span className="flex items-center gap-1.5">
              <Volume2 className="h-3.5 w-3.5 text-[#e5a438]" aria-hidden="true" />
              Google Gemini Human Voices
            </span>
            <span className="font-mono-tech text-[10px] text-[#f6f0e6]/40">
              gemini-2.5-flash-tts
            </span>
          </div>
          <div className="space-y-2">
            {DEMO_LANGUAGE_ORDER.map((lang) => {
              const meta = MULTILINGUAL_DEMOS[lang];
              const current = selectedVoices[lang] || 'Puck';
              const isPreviewing = previewingLang === lang;
              return (
                <div key={lang} className="flex items-center gap-2">
                  <label
                    htmlFor={`voice-${lang}`}
                    className="w-20 shrink-0 text-[11.5px] text-[#f6f0e6]/75"
                  >
                    <span aria-hidden="true">{meta.flag}</span> {meta.label}
                  </label>
                  <select
                    id={`voice-${lang}`}
                    value={current}
                    onChange={(e) => onSelectVoice(lang, e.target.value)}
                    className="min-w-0 flex-1 rounded-lg border border-white/12 bg-black/40 px-2.5 py-1.5 text-[11.5px] text-[#f6f0e6] focus:border-[#e5a438]/60 focus:outline-none"
                  >
                    {GEMINI_TTS_VOICES.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name} — {v.style}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => onPreviewVoice(lang, current)}
                    disabled={isPreviewing}
                    aria-label={`Preview ${meta.label} voice ${current}`}
                    className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-white/12 bg-white/[0.04] text-[#f6f0e6]/75 transition-colors hover:border-[#e5a438]/50 hover:text-[#e5a438] disabled:opacity-60"
                  >
                    {isPreviewing ? (
                      <Loader2 className="h-3 w-3 animate-spin text-[#e5a438]" aria-hidden="true" />
                    ) : (
                      <Play className="h-3 w-3 fill-current" aria-hidden="true" />
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* Latest Jev Decision Trace */}
        <div className="rounded-xl border border-white/10 bg-black/25 p-3.5">
          <div className="mb-2 flex items-center justify-between text-[11px] font-medium text-[#f6f0e6]/60">
            <span>Latest System One Probabilities</span>
            {lastTrace && (
              <span className="font-mono-tech text-[#e5a438]">
                noul: {(lastTrace.isActionableProb * 100).toFixed(0)}%
              </span>
            )}
          </div>
          {lastTrace ? (
            <div className="font-mono-tech space-y-1.5 text-[11px] text-[#f6f0e6]/80">
              <div className="flex justify-between">
                <span className="text-[#f6f0e6]/45">choice.action</span>
                <span>
                  {lastTrace.action}{' '}
                  <span className="text-[#4ade80]">
                    ({(lastTrace.actionConfidence * 100).toFixed(0)}%)
                  </span>
                </span>
              </div>
              {lastTrace.menuItem && (
                <div className="flex justify-between">
                  <span className="text-[#f6f0e6]/45">choice.menu_item</span>
                  <span>
                    {lastTrace.menuItem}{' '}
                    <span className="text-[#4ade80]">
                      ({((lastTrace.menuConfidence ?? 0.9) * 100).toFixed(0)}%)
                    </span>
                  </span>
                </div>
              )}
              {lastTrace.changes.map((c, idx) => (
                <div key={idx} className="flex justify-between">
                  <span className="text-[#f6f0e6]/45">choice.{c.field}</span>
                  <span>
                    {c.value}{' '}
                    <span className="text-[#e5a438]">
                      ({(c.confidence * 100).toFixed(0)}%)
                    </span>
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-[#f6f0e6]/35">
              Speak into the mic or play a language demo to see live calibrated probabilities.
            </p>
          )}
        </div>
      </div>
    </dialog>
  );
}
