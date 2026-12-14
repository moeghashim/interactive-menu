import { Play, RotateCcw, Square, Volume2, VolumeX } from 'lucide-react';
import type { ReactNode } from 'react';
import type { MenuVoice } from '../hooks/useMenuVoice';

interface ThemeHeaderProps {
  voice: MenuVoice;
  brand: ReactNode;
  /** Classes for the active demo pill, such as 'bg-[#e5a438]/20 text-[#e5a438]' */
  activeClass: string;
}

export function ThemeHeader({ voice, brand, activeClass }: ThemeHeaderProps) {
  const hasItems = voice.table.order.length > 0;
  const trace = voice.lastTrace;
  return (
    <header className="flex flex-wrap items-center justify-between gap-3 px-6 pt-5 pb-2 sm:px-8">
      <div className="flex items-center gap-3">{brand}</div>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => voice.setSoundEnabled((v) => !v)}
          aria-label={voice.soundEnabled ? 'Mute voice and chimes' : 'Unmute voice and chimes'}
          aria-pressed={voice.soundEnabled}
          className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-white/10 bg-white/[0.04] text-[#f6f0e6]/75 transition-colors hover:border-white/20 hover:bg-white/[0.08]"
        >
          {voice.soundEnabled ? (
            <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <VolumeX className="h-3.5 w-3.5 text-[#f6f0e6]/40" aria-hidden="true" />
          )}
        </button>

        {voice.menu.demos?.length ? (
          <div
            className="flex flex-wrap items-center rounded-full border border-white/10 bg-white/[0.03] p-0.5"
            role="group"
            aria-label="Play a sample order"
          >
            {voice.menu.demos.map((demo) => {
              const playing = voice.isSimulating && voice.activeDemoId === demo.id;
              return (
                <button
                  key={demo.id}
                  type="button"
                  onClick={() => (playing ? voice.stopDemo() : void voice.playDemo(demo.id))}
                  aria-label={`${playing ? 'Stop' : 'Play'} ${demo.label} sample order`}
                  className={`flex h-7 cursor-pointer items-center gap-1 rounded-full px-2.5 text-[11.5px] font-medium transition-colors ${
                    playing ? activeClass : 'text-[#f6f0e6]/70 hover:bg-white/[0.06] hover:text-[#f6f0e6]'
                  }`}
                >
                  {playing ? (
                    <Square className="h-2.5 w-2.5 fill-current" aria-hidden="true" />
                  ) : (
                    <Play className="h-2.5 w-2.5 fill-current opacity-60" aria-hidden="true" />
                  )}
                  <span aria-hidden="true">{demo.flag}</span>
                  <span>{demo.label}</span>
                </button>
              );
            })}
          </div>
        ) : null}

        <span
          title={
            trace
              ? `${voice.model} · ${trace.action} (${Math.round(trace.actionConfidence * 100)}%) · ${voice.totalCalls} calls`
              : voice.model
          }
          data-mode={voice.mode}
          className="flex h-8 items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3.5 text-xs font-medium text-[#f6f0e6]/80"
        >
          <span
            aria-hidden="true"
            className={`h-1.5 w-1.5 rounded-full ${voice.mode === 'jev' ? 'bg-[#4ade80]' : 'bg-[#e5a438]'}`}
          />
          <span>{voice.mode === 'jev' ? 'Jev Live' : 'Local Demo'}</span>
        </span>

        {hasItems && (
          <button
            type="button"
            onClick={voice.clearOrder}
            aria-label="Clear entire order"
            className="flex h-8 cursor-pointer items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.03] px-3 text-xs text-[#f6f0e6]/60 transition-colors hover:border-white/20 hover:text-[#f6f0e6]"
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            <span>Clear</span>
          </button>
        )}
      </div>
    </header>
  );
}
