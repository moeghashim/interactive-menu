import { SegmentedControl, SegmentedControlItem } from '@ui-sdk/react/segmented-control';
import { Flame, Snowflake, X } from 'lucide-react';
import { choiceLabel, formatMoney, groupById, itemById, type MenuFile } from '../../shared/menuFile';
import { linePhoto, linePrice, type OrderLine } from '../../shared/order';

interface CafeDrinkCardProps {
  menu: MenuFile;
  line: OrderLine;
  index: number;
  isFocused: boolean;
  onSetOption: (lineId: string, groupId: string, choiceId: string) => void;
  onRemove: (lineId: string) => void;
}

export function CafeDrinkCard({ menu, line, index, isFocused, onSetOption, onRemove }: CafeDrinkCardProps) {
  const item = itemById(menu, line.itemId);
  const temp = line.options.temp;
  const tempLabel = temp ? `${choiceLabel(menu, 'temp', temp)} ` : '';
  const flash = line.flash ?? [];

  return (
    <article
      className="burger-card group relative flex w-[250px] shrink-0 flex-col items-center select-none sm:w-[266px]"
      aria-label={`${item.name}, drink ${index + 1}`}
    >
      <button
        type="button"
        onClick={() => onRemove(line.id)}
        aria-label={`Remove ${item.name}`}
        className="absolute top-1 right-2 z-10 flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border border-emerald-200/15 bg-[#152a23]/90 text-[#f5f2ea]/60 opacity-0 transition-opacity hover:border-emerald-200/35 hover:text-[#f5f2ea] focus-visible:opacity-100 group-hover:opacity-100"
      >
        <X className="h-3.5 w-3.5" aria-hidden="true" />
      </button>

      <div className="relative mb-2 flex h-[176px] w-[176px] items-center justify-center sm:h-[192px] sm:w-[192px]">
        {isFocused && (
          <div aria-hidden="true" className="pointer-events-none absolute inset-4 rounded-full bg-[#7dd3a8]/[0.1] blur-2xl" />
        )}
        <img
          src={`/photos/${linePhoto(menu, line)}`}
          alt={`${tempLabel}${item.name}`}
          className="burger-photo-blend h-full w-full object-contain transition-transform duration-300"
          draggable={false}
        />
        {temp && (
          <span
            className={`absolute right-2 bottom-2 flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium backdrop-blur-sm ${
              temp === 'iced' ? 'border-sky-300/30 bg-sky-950/70 text-sky-200' : 'border-amber-300/30 bg-amber-950/70 text-amber-200'
            }`}
          >
            {temp === 'iced' ? <Snowflake className="h-2.5 w-2.5" aria-hidden="true" /> : <Flame className="h-2.5 w-2.5" aria-hidden="true" />}
            {choiceLabel(menu, 'temp', temp)}
          </span>
        )}
      </div>

      <div className="mb-3 flex items-baseline gap-2">
        <h2 className="text-[17px] font-semibold tracking-[-0.015em] text-[#f5f2ea]">
          {tempLabel}
          {item.name}
        </h2>
        <span className="font-mono-tech text-[11px] text-[#f5f2ea]/45">{formatMoney(menu, linePrice(menu, line))}</span>
      </div>

      <div className="flex w-full max-w-[244px] flex-col gap-2">
        {Object.keys(item.options ?? {}).map((groupId) => {
          const group = groupById(menu, groupId);
          if (!group) return null;
          const chosen = line.options[groupId];
          const flashed = flash.includes(groupId);
          return (
            <div key={groupId} className="flex items-center justify-between gap-2">
              <span className={`w-14 text-[11px] ${flashed ? 'text-[#e8c47a]' : 'text-[#f5f2ea]/45'}`}>{group.label}</span>
              <SegmentedControl
                value={chosen}
                onValueChange={(value) => {
                  if (value) onSetOption(line.id, groupId, value);
                }}
                aria-label={`${group.label} for ${item.name}`}
                className="flex flex-1 gap-0.5 rounded-full border border-emerald-200/10 bg-black/20 p-0.5"
              >
                {group.choices.map((choice) => (
                  <SegmentedControlItem
                    key={choice.id}
                    value={choice.id}
                    aria-label={choice.label}
                    className={`flex-1 cursor-pointer rounded-full py-1 text-[10.5px] font-medium transition-colors ${
                      chosen === choice.id
                        ? flashed
                          ? 'bg-[#e8c47a] text-[#11221c]'
                          : 'bg-[#7dd3a8]/22 text-[#f5f2ea]'
                        : 'text-[#f5f2ea]/45 hover:text-[#f5f2ea]/80'
                    }`}
                  >
                    {choice.short ?? choice.label}
                  </SegmentedControlItem>
                ))}
              </SegmentedControl>
            </div>
          );
        })}
      </div>
    </article>
  );
}
