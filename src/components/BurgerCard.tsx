import { SegmentedControl, SegmentedControlItem } from '@ui-sdk/react/segmented-control';
import { Toggle } from '@ui-sdk/react/toggle';
import { Minus, Plus, Star, X } from 'lucide-react';
import { choiceLabel, extraLabel, formatMoney, groupById, itemById, type MenuFile } from '../../shared/menuFile';
import { linePhoto, linePrice, type OrderLine } from '../../shared/order';
import { hasOptionIcons, OptionIcon } from './BurgerIcons';

interface BurgerCardProps {
  menu: MenuFile;
  line: OrderLine;
  index: number;
  isFocused: boolean;
  onSetOption: (lineId: string, groupId: string, choiceId: string) => void;
  onToggleExtra: (lineId: string, extraId: string) => void;
  onRemove: (lineId: string) => void;
  onChangeQuantity: (lineId: string, delta: number) => void;
  onInspectReviews?: (itemId: string) => void;
}

const scaleBy: Record<string, string> = { triple: 'scale-[1.06]', single: 'scale-[0.95]' };

export function BurgerCard({
  menu,
  line,
  index,
  isFocused,
  onSetOption,
  onToggleExtra,
  onRemove,
  onChangeQuantity,
  onInspectReviews,
}: BurgerCardProps) {
  const item = itemById(menu, line.itemId);
  const buzz = item.buzz;
  const qty = line.quantity;
  const flash = line.flash ?? [];
  const isAddedFlash = flash.includes('added') || flash.includes('quantity');
  const photoSrc = `/photos/${linePhoto(menu, line)}`;
  const imageScale = scaleBy[line.options.patties ?? ''] ?? 'scale-100';
  const offered = [...new Set([...(item.extras ?? []), ...(item.defaultExtras ?? [])])];

  return (
    <article
      className="burger-card group relative flex w-[244px] shrink-0 flex-col items-center select-none sm:w-[260px]"
      aria-label={`${item.name}, item ${index + 1}`}
    >
      <button
        type="button"
        onClick={() => onRemove(line.id)}
        aria-label={`Remove ${item.name}`}
        className="absolute top-1 right-2 z-10 flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border border-white/10 bg-[#231d19]/90 text-[#f6f0e6]/60 opacity-0 transition-opacity hover:border-white/25 hover:text-[#f6f0e6] focus-visible:opacity-100 group-hover:opacity-100"
      >
        <X className="h-3.5 w-3.5" aria-hidden="true" />
      </button>

      <div className="relative mb-2 flex h-[178px] w-[178px] items-center justify-center sm:h-[192px] sm:w-[192px]">
        {isFocused && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-4 rounded-full bg-[#e5a438]/[0.08] blur-2xl transition-opacity duration-500"
          />
        )}
        <img
          key={photoSrc}
          src={photoSrc}
          alt={item.name}
          className={`burger-photo-blend h-full w-full object-contain transition-transform duration-300 ease-out ${imageScale}`}
          draggable={false}
        />
        {qty > 1 && (
          <span
            aria-label={`Quantity ${qty}`}
            className={`font-mono-tech absolute top-1 left-2 rounded-full border px-2 py-0.5 text-xs font-bold transition-colors ${
              isAddedFlash ? 'border-[#e5a438] bg-[#e5a438] text-[#161311]' : 'border-[#e5a438]/50 bg-[#231d19]/95 text-[#e5a438]'
            }`}
          >
            {qty}×
          </span>
        )}
      </div>

      <div className="mb-2 flex flex-wrap items-center justify-center gap-1.5 text-center">
        <h2 className="text-[17px] font-semibold tracking-[-0.015em] text-[#f6f0e6]">{item.name}</h2>
        <span className="font-mono-tech text-[11px] text-[#f6f0e6]/42">{formatMoney(menu, linePrice(menu, line))}</span>
        {onInspectReviews && buzz?.reviews?.length ? (
          <button
            type="button"
            onClick={() => onInspectReviews(item.id)}
            aria-label={`Read ${buzz.reviewCount ?? buzz.reviews.length} reviews for ${item.name}`}
            className="inline-flex cursor-pointer items-center gap-0.5 rounded-full border border-[#e5a438]/30 bg-[#e5a438]/12 px-1.5 py-0.5 text-[10px] font-semibold text-[#e5a438] transition-colors hover:bg-[#e5a438]/25"
          >
            <Star className="h-2.5 w-2.5 fill-[#e5a438]" aria-hidden="true" />
            <span>{buzz.rating.toFixed(1)}</span>
          </button>
        ) : null}
      </div>

      <div className="mb-3 flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.03] px-2 py-0.5">
        <button
          type="button"
          onClick={() => onChangeQuantity(line.id, -1)}
          aria-label={`Decrease ${item.name} quantity`}
          className="flex h-5 w-5 cursor-pointer items-center justify-center rounded-full text-[#f6f0e6]/70 hover:bg-white/10 hover:text-[#f6f0e6]"
        >
          <Minus className="h-3 w-3" aria-hidden="true" />
        </button>
        <span
          className={`font-mono-tech min-w-[20px] text-center text-xs font-semibold transition-colors ${
            isAddedFlash ? 'text-[#e5a438]' : 'text-[#f6f0e6]'
          }`}
        >
          {qty}
        </span>
        <button
          type="button"
          onClick={() => onChangeQuantity(line.id, 1)}
          aria-label={`Increase ${item.name} quantity`}
          className="flex h-5 w-5 cursor-pointer items-center justify-center rounded-full text-[#f6f0e6]/70 hover:bg-white/10 hover:text-[#f6f0e6]"
        >
          <Plus className="h-3 w-3" aria-hidden="true" />
        </button>
      </div>

      <div className="flex w-full max-w-[224px] flex-col gap-1.5">
        {Object.keys(item.options ?? {}).map((groupId) => {
          const group = groupById(menu, groupId);
          if (!group) return null;
          const chosen = line.options[groupId];
          const flashed = flash.includes(groupId);
          const icons = hasOptionIcons(groupId, group.choices.map((c) => c.id));
          return (
            <div key={groupId} className="flex items-center justify-between gap-3">
              <SegmentedControl
                value={chosen}
                onValueChange={(value) => {
                  if (value) onSetOption(line.id, groupId, value);
                }}
                aria-label={`${group.label} for ${item.name}`}
                className="flex flex-wrap items-center gap-1"
              >
                {group.choices.map((choice) => (
                  <SegmentedControlItem
                    key={choice.id}
                    value={choice.id}
                    aria-label={choice.label}
                    className={
                      icons
                        ? 'flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border-0 bg-transparent p-0 transition-transform hover:scale-110'
                        : `cursor-pointer rounded-full border px-2 py-0.5 text-[10.5px] ${
                            chosen === choice.id
                              ? 'border-[#e5a438]/50 bg-[#e5a438]/15 text-[#f6f0e6]'
                              : 'border-white/10 bg-transparent text-[#f6f0e6]/40'
                          }`
                    }
                  >
                    {icons ? (
                      <OptionIcon groupId={groupId} choiceId={choice.id} active={chosen === choice.id} highlighted={flashed} />
                    ) : (
                      choice.label
                    )}
                  </SegmentedControlItem>
                ))}
              </SegmentedControl>
              {icons && (
                <span
                  className={`w-[86px] text-left text-[12.5px] font-medium transition-colors duration-300 ${
                    flashed ? 'text-[#e5a438]' : 'text-[#f6f0e6]/72'
                  }`}
                >
                  {choiceLabel(menu, groupId, chosen)}
                </span>
              )}
            </div>
          );
        })}
      </div>

      {offered.length > 0 && (
        <div
          className="mt-3.5 flex w-full max-w-[238px] flex-wrap justify-center gap-1.5"
          role="group"
          aria-label={`Ingredients for ${item.name}`}
        >
          {offered.map((extra) => {
            const active = line.extras.includes(extra);
            const flashed = flash.includes(`extra:${extra}`);
            const label = extraLabel(menu, extra);
            return (
              <Toggle
                key={extra}
                pressed={active}
                onPressedChange={() => onToggleExtra(line.id, extra)}
                aria-label={`${active ? 'Remove' : 'Add'} ${label} on ${item.name}`}
                className={`cursor-pointer rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-all duration-200 ${
                  flashed
                    ? 'border-[#e5a438] bg-[#e5a438]/20 text-[#e5a438]'
                    : active
                      ? 'border-[#e5a438]/35 bg-[#e5a438]/[0.12] text-[#f6f0e6] hover:border-[#e5a438]/60'
                      : 'border-white/[0.06] bg-transparent text-[#f6f0e6]/30 line-through decoration-[#f6f0e6]/25 hover:border-white/15 hover:text-[#f6f0e6]/60'
                }`}
              >
                {active ? `✓ ${label}` : `+ ${label}`}
              </Toggle>
            );
          })}
        </div>
      )}
    </article>
  );
}
