import {
  SegmentedControl,
  SegmentedControlItem,
} from '@ui-sdk/react/segmented-control';
import { Flame, Snowflake, X } from 'lucide-react';
import {
  CAFE_MENU,
  CAFFEINE_LABELS,
  MILK_LABELS,
  SUGAR_LABELS,
  TEMP_LABELS,
  getCafeItemPrice,
  type CafeOrderItem,
  type CaffeineOption,
  type DrinkTemp,
  type MilkOption,
  type SugarOption,
} from '../../shared/cafeMenu';

interface CafeDrinkCardProps {
  item: CafeOrderItem;
  index: number;
  isFocused: boolean;
  onUpdate: (
    id: string,
    patch: Partial<Pick<CafeOrderItem, 'temp' | 'milk' | 'sugar' | 'caffeine'>>,
  ) => void;
  onRemove: (id: string) => void;
}

const TEMP_OPTS: DrinkTemp[] = ['hot', 'iced'];
const MILK_OPTS: MilkOption[] = ['whole', 'oat', 'almond', 'none'];
const SUGAR_OPTS: SugarOption[] = ['none', 'less', 'regular', 'extra'];
const CAFFEINE_OPTS: CaffeineOption[] = ['regular', 'decaf', 'extra_shot'];

const MILK_SHORT: Record<MilkOption, string> = {
  whole: 'Whole',
  oat: 'Oat',
  almond: 'Almond',
  none: 'None',
};

const SUGAR_SHORT: Record<SugarOption, string> = {
  none: '0%',
  less: '50%',
  regular: '100%',
  extra: '125%',
};

const CAFFEINE_SHORT: Record<CaffeineOption, string> = {
  regular: 'Reg',
  decaf: 'Decaf',
  extra_shot: '+Shot',
};

export function CafeDrinkCard({
  item,
  index,
  isFocused,
  onUpdate,
  onRemove,
}: CafeDrinkCardProps) {
  const menu = CAFE_MENU[item.drinkId];
  const price = getCafeItemPrice(item);

  const flashTemp = Boolean(item.justUpdated?.temp);
  const flashMilk = Boolean(item.justUpdated?.milk);
  const flashSugar = Boolean(item.justUpdated?.sugar);
  const flashCaf = Boolean(item.justUpdated?.caffeine);

  return (
    <article
      className="burger-card group relative flex w-[250px] shrink-0 flex-col items-center select-none sm:w-[266px]"
      aria-label={`${menu.name}, drink ${index + 1}`}
    >
      <button
        type="button"
        onClick={() => onRemove(item.id)}
        aria-label={`Remove ${menu.name}`}
        className="absolute top-1 right-2 z-10 flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border border-emerald-200/15 bg-[#152a23]/90 text-[#f5f2ea]/60 opacity-0 transition-opacity hover:border-emerald-200/35 hover:text-[#f5f2ea] focus-visible:opacity-100 group-hover:opacity-100"
      >
        <X className="h-3.5 w-3.5" aria-hidden="true" />
      </button>

      {/* Studio drink photo blended seamlessly into dark emerald */}
      <div className="relative mb-2 flex h-[176px] w-[176px] items-center justify-center sm:h-[192px] sm:w-[192px]">
        {isFocused && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-4 rounded-full bg-[#7dd3a8]/[0.1] blur-2xl"
          />
        )}
        <img
          src={menu.image}
          alt={`${TEMP_LABELS[item.temp]} ${menu.name}`}
          className="burger-photo-blend h-full w-full object-contain transition-transform duration-300"
          draggable={false}
        />
        <span
          className={`absolute right-2 bottom-2 flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium backdrop-blur-sm ${
            item.temp === 'iced'
              ? 'border-sky-300/30 bg-sky-950/70 text-sky-200'
              : 'border-amber-300/30 bg-amber-950/70 text-amber-200'
          }`}
        >
          {item.temp === 'iced' ? (
            <Snowflake className="h-2.5 w-2.5" aria-hidden="true" />
          ) : (
            <Flame className="h-2.5 w-2.5" aria-hidden="true" />
          )}
          {TEMP_LABELS[item.temp]}
        </span>
      </div>

      {/* Title & price */}
      <div className="mb-3 flex items-baseline gap-2">
        <h2 className="text-[17px] font-semibold tracking-[-0.015em] text-[#f5f2ea]">
          {TEMP_LABELS[item.temp]} {menu.name}
        </h2>
        <span className="font-mono-tech text-[11px] text-[#f5f2ea]/45">
          ${price.toFixed(2)}
        </span>
      </div>

      {/* 4 Modifier Rows powered by @ui-sdk/react SegmentedControl */}
      <div className="flex w-full max-w-[244px] flex-col gap-2">
        {/* Temp */}
        <div className="flex items-center justify-between gap-2">
          <span className={`w-14 text-[11px] ${flashTemp ? 'text-[#e8c47a]' : 'text-[#f5f2ea]/45'}`}>
            Temp
          </span>
          <SegmentedControl
            value={item.temp}
            onValueChange={(val) => {
              if (val) onUpdate(item.id, { temp: val });
            }}
            aria-label={`Temperature for ${menu.name}`}
            className="flex flex-1 gap-1 rounded-full border border-emerald-200/10 bg-black/20 p-0.5"
          >
            {TEMP_OPTS.map((opt) => (
              <SegmentedControlItem
                key={opt}
                value={opt}
                className={`flex-1 cursor-pointer rounded-full py-1 text-[11px] font-medium transition-colors ${
                  item.temp === opt
                    ? flashTemp
                      ? 'bg-[#e8c47a] text-[#11221c]'
                      : 'bg-[#7dd3a8]/22 text-[#f5f2ea]'
                    : 'text-[#f5f2ea]/45 hover:text-[#f5f2ea]/80'
                }`}
              >
                {TEMP_LABELS[opt]}
              </SegmentedControlItem>
            ))}
          </SegmentedControl>
        </div>

        {/* Milk */}
        <div className="flex items-center justify-between gap-2">
          <span className={`w-14 text-[11px] ${flashMilk ? 'text-[#e8c47a]' : 'text-[#f5f2ea]/45'}`}>
            Milk
          </span>
          <SegmentedControl
            value={item.milk}
            onValueChange={(val) => {
              if (val) onUpdate(item.id, { milk: val });
            }}
            aria-label={`Milk for ${menu.name}`}
            className="flex flex-1 gap-0.5 rounded-full border border-emerald-200/10 bg-black/20 p-0.5"
          >
            {MILK_OPTS.map((opt) => (
              <SegmentedControlItem
                key={opt}
                value={opt}
                aria-label={MILK_LABELS[opt]}
                className={`flex-1 cursor-pointer rounded-full py-1 text-[10.5px] font-medium transition-colors ${
                  item.milk === opt
                    ? flashMilk
                      ? 'bg-[#e8c47a] text-[#11221c]'
                      : 'bg-[#7dd3a8]/22 text-[#f5f2ea]'
                    : 'text-[#f5f2ea]/45 hover:text-[#f5f2ea]/80'
                }`}
              >
                {MILK_SHORT[opt]}
              </SegmentedControlItem>
            ))}
          </SegmentedControl>
        </div>

        {/* Sugar */}
        <div className="flex items-center justify-between gap-2">
          <span className={`w-14 text-[11px] ${flashSugar ? 'text-[#e8c47a]' : 'text-[#f5f2ea]/45'}`}>
            Sugar
          </span>
          <SegmentedControl
            value={item.sugar}
            onValueChange={(val) => {
              if (val) onUpdate(item.id, { sugar: val });
            }}
            aria-label={`Sugar for ${menu.name}`}
            className="flex flex-1 gap-0.5 rounded-full border border-emerald-200/10 bg-black/20 p-0.5"
          >
            {SUGAR_OPTS.map((opt) => (
              <SegmentedControlItem
                key={opt}
                value={opt}
                aria-label={SUGAR_LABELS[opt]}
                className={`flex-1 cursor-pointer rounded-full py-1 text-[10.5px] font-medium transition-colors ${
                  item.sugar === opt
                    ? flashSugar
                      ? 'bg-[#e8c47a] text-[#11221c]'
                      : 'bg-[#7dd3a8]/22 text-[#f5f2ea]'
                    : 'text-[#f5f2ea]/45 hover:text-[#f5f2ea]/80'
                }`}
              >
                {SUGAR_SHORT[opt]}
              </SegmentedControlItem>
            ))}
          </SegmentedControl>
        </div>

        {/* Caffeine */}
        <div className="flex items-center justify-between gap-2">
          <span className={`w-14 text-[11px] ${flashCaf ? 'text-[#e8c47a]' : 'text-[#f5f2ea]/45'}`}>
            Caffeine
          </span>
          <SegmentedControl
            value={item.caffeine}
            onValueChange={(val) => {
              if (val) onUpdate(item.id, { caffeine: val });
            }}
            aria-label={`Caffeine for ${menu.name}`}
            className="flex flex-1 gap-0.5 rounded-full border border-emerald-200/10 bg-black/20 p-0.5"
          >
            {CAFFEINE_OPTS.map((opt) => (
              <SegmentedControlItem
                key={opt}
                value={opt}
                aria-label={CAFFEINE_LABELS[opt]}
                className={`flex-1 cursor-pointer rounded-full py-1 text-[10.5px] font-medium transition-colors ${
                  item.caffeine === opt
                    ? flashCaf
                      ? 'bg-[#e8c47a] text-[#11221c]'
                      : 'bg-[#7dd3a8]/22 text-[#f5f2ea]'
                    : 'text-[#f5f2ea]/45 hover:text-[#f5f2ea]/80'
                }`}
              >
                {CAFFEINE_SHORT[opt]}
              </SegmentedControlItem>
            ))}
          </SegmentedControl>
        </div>
      </div>
    </article>
  );
}
