import {
  SegmentedControl,
  SegmentedControlItem,
} from '@ui-sdk/react/segmented-control';
import { Toggle } from '@ui-sdk/react/toggle';
import { Minus, Plus, Star, X } from 'lucide-react';
import {
  ALL_TOPPINGS,
  BUN_LABELS,
  BURGER_BUZZ,
  BURGER_MENU,
  CHEESE_LABELS,
  HEAT_LABELS,
  PATTY_LABELS,
  TOPPING_LABELS,
  getBurgerImage,
  getItemPrice,
  type BunStyle,
  type CheeseOption,
  type HeatLevel,
  type OrderItem,
  type PattyCount,
  type ToppingId,
} from '../../shared/menu';
import { BunIcon, CheeseIcon, HeatIcon, PattyIcon } from './BurgerIcons';

interface BurgerCardProps {
  item: OrderItem;
  index: number;
  isFocused: boolean;
  onUpdate: (
    id: string,
    patch: Partial<Pick<OrderItem, 'patties' | 'cheese' | 'heat' | 'bun'>>,
  ) => void;
  onToggleTopping: (id: string, topping: ToppingId) => void;
  onRemove: (id: string) => void;
  onIncrement?: (id: string) => void;
  onDecrement?: (id: string) => void;
  onInspectReviews?: (menuId: OrderItem['menuId']) => void;
}

const PATTY_OPTIONS: PattyCount[] = ['single', 'double', 'triple'];
const CHEESE_OPTIONS: CheeseOption[] = ['american', 'swiss', 'cheddar', 'none'];
const HEAT_OPTIONS: HeatLevel[] = ['mild', 'medium', 'spicy'];
const BUN_OPTIONS: BunStyle[] = ['brioche', 'lettuce_wrap', 'gluten_free'];

export function BurgerCard({
  item,
  index,
  isFocused,
  onUpdate,
  onToggleTopping,
  onRemove,
  onIncrement,
  onDecrement,
  onInspectReviews,
}: BurgerCardProps) {
  const menu = BURGER_MENU[item.menuId];
  const buzz = BURGER_BUZZ[item.menuId];
  const qty = item.quantity || 1;
  const price = getItemPrice(item) * qty;
  const isAddedFlash = Boolean(item.justUpdated?.added);

  const isPattyFlash = Boolean(item.justUpdated?.patties);
  const isCheeseFlash = Boolean(item.justUpdated?.cheese);
  const isHeatFlash = Boolean(item.justUpdated?.heat);
  const isBunFlash = Boolean(item.justUpdated?.bun);

  const photoSrc = getBurgerImage(item);
  const imageScale =
    item.patties === 'triple'
      ? 'scale-[1.06]'
      : item.patties === 'single'
        ? 'scale-[0.95]'
        : 'scale-100';

  return (
    <article
      className="burger-card group relative flex w-[244px] shrink-0 flex-col items-center select-none sm:w-[260px]"
      aria-label={`${menu.name}, item ${index + 1}`}
    >
      {/* Subtle remove button on hover / focus */}
      <button
        type="button"
        onClick={() => onRemove(item.id)}
        aria-label={`Remove ${menu.name}`}
        className="absolute top-1 right-2 z-10 flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border border-white/10 bg-[#231d19]/90 text-[#f6f0e6]/60 opacity-0 transition-opacity hover:border-white/25 hover:text-[#f6f0e6] focus-visible:opacity-100 group-hover:opacity-100"
      >
        <X className="h-3.5 w-3.5" aria-hidden="true" />
      </button>

      {/* Photorealistic studio burger photo that swaps live on visual variants */}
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
          alt={menu.name}
          className={`burger-photo-blend h-full w-full object-contain transition-transform duration-300 ease-out ${imageScale}`}
          draggable={false}
        />
        {qty > 1 && (
          <span
            aria-label={`Quantity ${qty}`}
            className={`font-mono-tech absolute top-1 left-2 rounded-full border px-2 py-0.5 text-xs font-bold transition-colors ${
              isAddedFlash
                ? 'border-[#e5a438] bg-[#e5a438] text-[#161311]'
                : 'border-[#e5a438]/50 bg-[#231d19]/95 text-[#e5a438]'
            }`}
          >
            {qty}×
          </span>
        )}
      </div>

      {/* Title, live price & clickable star rating */}
      <div className="mb-2 flex flex-wrap items-center justify-center gap-1.5 text-center">
        <h2 className="text-[17px] font-semibold tracking-[-0.015em] text-[#f6f0e6]">
          {menu.name}
        </h2>
        <span className="font-mono-tech text-[11px] text-[#f6f0e6]/42">
          ${price.toFixed(2)}
        </span>
        {onInspectReviews && (
          <button
            type="button"
            onClick={() => onInspectReviews(item.menuId)}
            aria-label={`Read ${buzz.reviewCount} reviews for ${menu.name}`}
            className="inline-flex cursor-pointer items-center gap-0.5 rounded-full border border-[#e5a438]/30 bg-[#e5a438]/12 px-1.5 py-0.5 text-[10px] font-semibold text-[#e5a438] transition-colors hover:bg-[#e5a438]/25"
          >
            <Star className="h-2.5 w-2.5 fill-[#e5a438]" aria-hidden="true" />
            <span>{buzz.rating.toFixed(1)}</span>
          </button>
        )}
      </div>

      {/* Quantity stepper (- 1 +) */}
      {onIncrement && onDecrement && (
        <div className="mb-3 flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.03] px-2 py-0.5">
          <button
            type="button"
            onClick={() => onDecrement(item.id)}
            aria-label={`Decrease ${menu.name} quantity`}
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
            onClick={() => onIncrement(item.id)}
            aria-label={`Increase ${menu.name} quantity`}
            className="flex h-5 w-5 cursor-pointer items-center justify-center rounded-full text-[#f6f0e6]/70 hover:bg-white/10 hover:text-[#f6f0e6]"
          >
            <Plus className="h-3 w-3" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* 4 Core Modifier Rows powered by @ui-sdk/react SegmentedControl */}
      <div className="flex w-full max-w-[224px] flex-col gap-1.5">
        {/* Row 1: Patties */}
        <div className="flex items-center justify-between gap-3">
          <SegmentedControl
            value={item.patties}
            onValueChange={(val) => {
              if (val) onUpdate(item.id, { patties: val });
            }}
            aria-label={`Patty count for ${menu.name}`}
            className="flex items-center gap-1"
          >
            {PATTY_OPTIONS.map((opt) => (
              <SegmentedControlItem
                key={opt}
                value={opt}
                aria-label={PATTY_LABELS[opt]}
                className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border-0 bg-transparent p-0 transition-transform hover:scale-110"
              >
                <PattyIcon
                  count={opt}
                  active={item.patties === opt}
                  highlighted={isPattyFlash}
                />
              </SegmentedControlItem>
            ))}
          </SegmentedControl>
          <span
            className={`w-[86px] text-left text-[12.5px] font-medium transition-colors duration-300 ${
              isPattyFlash ? 'text-[#e5a438]' : 'text-[#f6f0e6]/72'
            }`}
          >
            {PATTY_LABELS[item.patties]}
          </span>
        </div>

        {/* Row 2: Cheese */}
        <div className="flex items-center justify-between gap-3">
          <SegmentedControl
            value={item.cheese}
            onValueChange={(val) => {
              if (val) onUpdate(item.id, { cheese: val });
            }}
            aria-label={`Cheese for ${menu.name}`}
            className="flex items-center gap-0.5"
          >
            {CHEESE_OPTIONS.map((opt) => (
              <SegmentedControlItem
                key={opt}
                value={opt}
                aria-label={CHEESE_LABELS[opt]}
                className="flex h-7 w-6 cursor-pointer items-center justify-center rounded-md border-0 bg-transparent p-0 transition-transform hover:scale-110"
              >
                <CheeseIcon
                  option={opt}
                  active={item.cheese === opt}
                  highlighted={isCheeseFlash}
                />
              </SegmentedControlItem>
            ))}
          </SegmentedControl>
          <span
            className={`w-[86px] text-left text-[12.5px] font-medium transition-colors duration-300 ${
              isCheeseFlash ? 'text-[#e5a438]' : 'text-[#f6f0e6]/72'
            }`}
          >
            {CHEESE_LABELS[item.cheese]}
          </span>
        </div>

        {/* Row 3: Heat / Spice */}
        <div className="flex items-center justify-between gap-3">
          <SegmentedControl
            value={item.heat}
            onValueChange={(val) => {
              if (val) onUpdate(item.id, { heat: val });
            }}
            aria-label={`Spice level for ${menu.name}`}
            className="flex items-center gap-1"
          >
            {HEAT_OPTIONS.map((opt) => (
              <SegmentedControlItem
                key={opt}
                value={opt}
                aria-label={HEAT_LABELS[opt]}
                className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border-0 bg-transparent p-0 transition-transform hover:scale-110"
              >
                <HeatIcon
                  level={opt}
                  active={item.heat === opt}
                  highlighted={isHeatFlash}
                />
              </SegmentedControlItem>
            ))}
          </SegmentedControl>
          <span
            className={`w-[86px] text-left text-[12.5px] font-medium transition-colors duration-300 ${
              isHeatFlash ? 'text-[#e5a438]' : 'text-[#f6f0e6]/72'
            }`}
          >
            {HEAT_LABELS[item.heat]}
          </span>
        </div>

        {/* Row 4: Bun / Wrap */}
        <div className="flex items-center justify-between gap-3">
          <SegmentedControl
            value={item.bun}
            onValueChange={(val) => {
              if (val) onUpdate(item.id, { bun: val });
            }}
            aria-label={`Bun style for ${menu.name}`}
            className="flex items-center gap-1"
          >
            {BUN_OPTIONS.map((opt) => (
              <SegmentedControlItem
                key={opt}
                value={opt}
                aria-label={BUN_LABELS[opt]}
                className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border-0 bg-transparent p-0 transition-transform hover:scale-110"
              >
                <BunIcon
                  style={opt}
                  active={item.bun === opt}
                  highlighted={isBunFlash}
                />
              </SegmentedControlItem>
            ))}
          </SegmentedControl>
          <span
            className={`w-[86px] text-left text-[12.5px] font-medium transition-colors duration-300 ${
              isBunFlash ? 'text-[#e5a438]' : 'text-[#f6f0e6]/72'
            }`}
          >
            {BUN_LABELS[item.bun]}
          </span>
        </div>
      </div>

      {/* Add / Remove ANY Ingredient Chips powered by @ui-sdk/react Toggle */}
      <div
        className="mt-3.5 flex w-full max-w-[238px] flex-wrap justify-center gap-1.5"
        role="group"
        aria-label={`Ingredients for ${menu.name}`}
      >
        {ALL_TOPPINGS.map((topping) => {
          const active = item.toppings.includes(topping);
          const flashed = Boolean(item.justUpdated?.[`topping:${topping}`]);
          return (
            <Toggle
              key={topping}
              pressed={active}
              onPressedChange={() => onToggleTopping(item.id, topping)}
              aria-label={`${active ? 'Remove' : 'Add'} ${TOPPING_LABELS[topping]} on ${menu.name}`}
              className={`cursor-pointer rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-all duration-200 ${
                flashed
                  ? 'border-[#e5a438] bg-[#e5a438]/20 text-[#e5a438]'
                  : active
                    ? 'border-[#e5a438]/35 bg-[#e5a438]/[0.12] text-[#f6f0e6] hover:border-[#e5a438]/60'
                    : 'border-white/[0.06] bg-transparent text-[#f6f0e6]/30 line-through decoration-[#f6f0e6]/25 hover:border-white/15 hover:text-[#f6f0e6]/60'
              }`}
            >
              {active ? `✓ ${TOPPING_LABELS[topping]}` : `+ ${TOPPING_LABELS[topping]}`}
            </Toggle>
          );
        })}
      </div>
    </article>
  );
}
