import { Flame, Plus, Sparkles, Star, ThumbsUp, X } from 'lucide-react';
import { formatMoney, itemById, type MenuFile } from '../../shared/menuFile';

interface ReviewSpotlightModalProps {
  menu: MenuFile;
  itemId: string | null;
  onClose: () => void;
  onAdd: (itemId: string) => void;
}

export function ReviewSpotlightModal({ menu, itemId, onClose, onAdd }: ReviewSpotlightModalProps) {
  if (!itemId) return null;
  const burger = itemById(menu, itemId);
  const buzz = burger.buzz;
  if (!buzz) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="rave-modal-title"
      onClick={onClose}
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4 pb-24 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="burger-card w-full max-w-xl rounded-3xl border border-[#e5a438]/30 bg-[#1d1814] p-6 shadow-[0_32px_90px_rgba(0,0,0,0.75)]"
      >
        {/* Hero Header */}
        <div className="flex items-center gap-4">
          <div className="relative h-24 w-24 shrink-0 sm:h-28 sm:w-28">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-2 rounded-full bg-[#e5a438]/18 blur-xl"
            />
            <img
              src={`/photos/${burger.photo}`}
              alt={burger.name}
              className="burger-photo-blend relative h-full w-full object-contain"
              draggable={false}
            />
          </div>

          <div className="min-w-0 flex-1">
            <div className="inline-flex items-center gap-1 rounded-full border border-[#e5a438]/35 bg-[#e5a438]/15 px-2.5 py-0.5 text-[10.5px] font-semibold tracking-wide text-[#e5a438] uppercase">
              <Sparkles className="h-3 w-3" aria-hidden="true" />
              {buzz.badge}
            </div>
            <h2
              id="rave-modal-title"
              className="font-display mt-1 text-2xl font-semibold text-[#f6f0e6]"
            >
              {burger.name}
            </h2>
            <p className="mt-0.5 text-xs text-[#f6f0e6]/55">{burger.description}</p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close customer reviews"
            className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full bg-white/[0.06] text-[#f6f0e6]/70 hover:bg-white/[0.12] hover:text-[#f6f0e6]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Social Proof Stat Strip */}
        <div className="mt-4 grid grid-cols-3 gap-2 rounded-2xl border border-white/[0.08] bg-black/25 p-3">
          <div className="flex flex-col items-center text-center">
            <div className="flex items-center gap-1 text-base font-bold text-[#e5a438]">
              <Star className="h-4 w-4 fill-[#e5a438] text-[#e5a438]" aria-hidden="true" />
              <span>{buzz.rating.toFixed(1)}</span>
            </div>
            <span className="text-[10.5px] text-[#f6f0e6]/50">
              {(buzz.reviewCount ?? buzz.reviews?.length ?? 0).toLocaleString()} reviews
            </span>
          </div>
          <div className="flex flex-col items-center border-x border-white/[0.08] text-center">
            <div className="flex items-center gap-1 text-base font-bold text-[#4ade80]">
              <ThumbsUp className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{buzz.wouldOrderAgainPct ?? '—'}%</span>
            </div>
            <span className="text-[10.5px] text-[#f6f0e6]/50">Would order again</span>
          </div>
          <div className="flex flex-col items-center text-center">
            <div className="flex items-center gap-1 text-base font-bold text-[#f6f0e6]">
              <Flame className="h-4 w-4 text-[#e5a438]" aria-hidden="true" />
              <span>{buzz.orderedToday ?? '—'}</span>
            </div>
            <span className="text-[10.5px] text-[#f6f0e6]/50">Ordered today</span>
          </div>
        </div>

        {/* Flavor Crave Tags */}
        <div className="mt-3.5 flex flex-wrap gap-1.5">
          {(buzz.flavorTags ?? []).map((tag) => (
            <span
              key={tag}
              className="rounded-full border border-[#e5a438]/25 bg-[#e5a438]/10 px-2.5 py-0.5 text-[11px] font-medium text-[#f6f0e6]/85"
            >
              ✦ {tag}
            </span>
          ))}
        </div>

        {/* 3 Customer Rave Cards */}
        <div className="mt-4 space-y-2.5">
          {(buzz.reviews ?? []).map((rev) => (
            <div
              key={`${rev.author}-${rev.timeAgo}`}
              className="rounded-2xl border border-white/[0.08] bg-white/[0.03] p-3"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-[#f6f0e6]">{rev.author}</span>
                  <span className="flex items-center gap-0.5 text-[#e5a438]" aria-label={`${rev.rating} out of 5 stars`}>
                    {Array.from({ length: rev.rating }).map((_, idx) => (
                      <Star
                        key={idx}
                        className="h-2.5 w-2.5 fill-[#e5a438] text-[#e5a438]"
                        aria-hidden="true"
                      />
                    ))}
                  </span>
                </div>
                <span className="text-[10.5px] text-[#f6f0e6]/40">{rev.timeAgo}</span>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-[#f6f0e6]/88">
                “{rev.quote}”
              </p>
              <div className="mt-1.5 text-[10.5px] font-medium text-[#e5a438]/80">
                Verified order{rev.detail ? ` · ${rev.detail}` : ''}
              </div>
            </div>
          ))}
        </div>

        {/* CTA Bar */}
        <div className="mt-5 flex items-center gap-2.5 border-t border-white/[0.08] pt-4">
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-full border border-white/15 bg-white/[0.04] px-4 py-2.5 text-xs font-semibold text-[#f6f0e6]/75 hover:bg-white/[0.08]"
          >
            Back to Menu
          </button>
          <button
            type="button"
            onClick={() => {
              onAdd(burger.id);
              onClose();
            }}
            className="flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-full bg-[#e5a438] py-2.5 text-xs font-semibold text-[#161311] shadow-[0_6px_24px_rgba(229,164,56,0.3)] hover:brightness-105"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Craving It — Add {burger.shortName} · {formatMoney(menu, burger.price)}
          </button>
        </div>
      </div>
    </div>
  );
}
