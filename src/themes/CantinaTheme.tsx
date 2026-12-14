import { AlertTriangle, Check, CheckCircle2, Flame, Info, Plus, ShieldCheck, Users, UtensilsCrossed, X } from 'lucide-react';
import {
  choiceLabel,
  exclusionReasons,
  extraLabel,
  formatMoney,
  groupById,
  itemById,
  tagLabel,
  type MenuFile,
  type MenuItem,
} from '../../shared/menuFile';
import { lineChanges, linePrice, orderTotal, SHARED_TABLE } from '../../shared/order';
import { ThemeHeader } from '../components/ThemeHeader';
import { VoiceBar } from '../components/VoiceBar';
import { useMenuVoice } from '../hooks/useMenuVoice';

const INGREDIENT_ICONS: Array<[string[], string, string?]> = [
  [['peanut'], '🥜', 'Nut Allergen'],
  [['almond'], '🌰', 'Tree Nut'],
  [['sesame'], '🫘', 'Sesame'],
  [['rum', 'alcohol'], '🥃', 'Alcohol'],
  [['pork', 'carnitas'], '🥩', 'Pork'],
  [['wheat', 'flour'], '🌾', 'Gluten'],
  [['cheese', 'cotija'], '🧀', 'Dairy'],
  [['milk', 'cream', 'crema', 'cajeta', 'butter', 'ghee', 'yogurt'], '🥛', 'Dairy'],
  [['egg'], '🥚', 'Egg'],
  [['avocado'], '🥑'],
  [['jalapeño', 'chile', 'tajín'], '🌶️'],
  [['lime'], '🍋‍🟩'],
  [['onion'], '🧅'],
  [['tomato'], '🍅'],
  [['cilantro', 'oregano', 'bay'], '🌿'],
  [['corn', 'tortilla'], '🌽'],
  [['chicken'], '🍗'],
  [['beef', 'consommé'], '🥩'],
  [['chocolate'], '🍫'],
  [['rice'], '🍚'],
  [['strawberr'], '🍓'],
  [['cinnamon', 'sugar', 'vanilla'], '✨'],
  [['salt'], '🧂'],
];

function ingredientVisual(ingredient: string): { icon: string; alert?: string } {
  const text = ingredient.toLowerCase();
  const match = INGREDIENT_ICONS.find(([words]) => words.some((w) => text.includes(w)));
  return match ? { icon: match[1], alert: match[2] } : { icon: '🍽️' };
}

const offeredExtras = (item: MenuItem) => [...new Set([...(item.extras ?? []), ...(item.defaultExtras ?? [])])];

export function CantinaTheme({ menu }: { menu: MenuFile }) {
  const voice = useMenuVoice(menu);
  const { table } = voice;
  const total = orderTotal(menu, table.order);
  const hasFilters = table.rules.length > 0 || table.avoid.length > 0;
  const inspected = table.inspectedItemId ? itemById(menu, table.inspectedItemId) : null;
  const assignees = [{ id: SHARED_TABLE, label: 'Shared Table' }, ...table.guests.map((g) => ({ id: g.id, label: g.label }))];
  const assigneeLabel = (id: string) => assignees.find((a) => a.id === id)?.label ?? id;
  const receiptGroups = assignees.filter((a) => table.order.some((l) => l.guestId === a.id));
  const banner = voice.reply ?? voice.staffMessage ?? menu.restaurant.hint;

  return (
    <div className="flex min-h-screen flex-col bg-[#1a1210] text-[#faf3e8]">
      <div aria-live="polite" aria-atomic="true" className="visually-hidden">
        {voice.announcement}
      </div>

      <ThemeHeader
        voice={voice}
        activeClass="bg-[#e86f42]/25 text-[#f0b443]"
        brand={
          <span className="font-display flex items-center gap-2 text-lg font-semibold tracking-tight text-[#faf3e8]">
            <UtensilsCrossed className="h-4 w-4 text-[#e86f42]" aria-hidden="true" />
            {menu.restaurant.brand ?? menu.restaurant.name}
          </span>
        }
      />

      {table.stage !== 'sent' && (
        <>
          <div className="mx-auto mt-2 flex w-full max-w-6xl flex-wrap items-center justify-center gap-1.5 px-6" role="group" aria-label="Dietary filters">
            {(menu.dietaryRules ?? []).map((rule) => {
              const active = table.rules.includes(rule.id);
              return (
                <button
                  key={rule.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => voice.toggleRule(rule.id)}
                  className={`cursor-pointer rounded-full border px-3 py-1 text-[11.5px] font-medium transition-colors ${
                    active
                      ? 'border-[#e86f42] bg-[#e86f42]/20 text-[#f0b443]'
                      : 'border-orange-200/10 bg-white/[0.025] text-[#faf3e8]/60 hover:border-orange-200/25 hover:text-[#faf3e8]'
                  }`}
                >
                  {active ? `✓ ${rule.label}` : rule.label}
                </button>
              );
            })}
            {(menu.allergens ?? []).length > 0 && <span className="mx-1 h-3.5 w-px bg-orange-200/15" aria-hidden="true" />}
            {(menu.allergens ?? []).map((allergen) => {
              const active = table.avoid.includes(allergen.id);
              return (
                <button
                  key={allergen.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => voice.toggleAvoid(allergen.id)}
                  className={`cursor-pointer rounded-full border px-2.5 py-1 text-[11px] transition-colors ${
                    active
                      ? 'border-red-400/60 bg-red-500/20 text-red-200'
                      : 'border-orange-200/10 bg-white/[0.02] text-[#faf3e8]/50 hover:border-orange-200/25 hover:text-[#faf3e8]'
                  }`}
                >
                  {active ? `✕ No ${allergen.label}` : `No ${allergen.label}`}
                </button>
              );
            })}
          </div>

          <div className="mx-auto mt-2.5 flex w-full max-w-6xl flex-wrap items-center justify-center gap-2 px-6" role="group" aria-label="Ordering for">
            <span className="inline-flex items-center gap-1.5 text-[11px] text-[#faf3e8]/50">
              <Users className="h-3.5 w-3.5 text-[#f0b443]" aria-hidden="true" />
              Ordering for:
            </span>
            {assignees.map((a) => {
              const guest = table.guests.find((g) => g.id === a.id);
              const active = table.activeGuestId === a.id;
              return (
                <button
                  key={a.id}
                  type="button"
                  aria-pressed={active}
                  data-guest={a.id}
                  onClick={() => voice.setActiveGuest(a.id)}
                  className={`inline-flex cursor-pointer items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-all ${
                    active
                      ? 'border-[#e86f42] bg-[#e86f42]/25 text-[#faf3e8] ring-2 ring-[#e86f42]/40'
                      : guest?.kind === 'kid'
                        ? 'border-sky-300/35 bg-sky-500/15 text-sky-200 hover:border-sky-300/60'
                        : guest && guest.rules.length > 0
                          ? 'border-[#f0b443]/45 bg-[#f0b443]/15 text-[#f0b443] hover:border-[#f0b443]'
                          : 'border-orange-200/15 bg-white/[0.05] text-[#faf3e8]/80 hover:border-orange-200/35'
                  }`}
                >
                  {active && <span className="h-1.5 w-1.5 rounded-full bg-[#f0b443]" aria-hidden="true" />}
                  {a.label}
                  {guest && guest.rules.length > 0 && (
                    <span className="text-[10px] opacity-85">· {guest.rules.map((r) => tagLabel(menu.dietaryRules, r)).join(', ')}</span>
                  )}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => voice.addGuest('adult')}
              className="cursor-pointer rounded-full border border-dashed border-orange-200/20 px-2 py-0.5 text-[10.5px] text-[#faf3e8]/55 hover:border-[#f0b443]/50 hover:text-[#faf3e8]"
            >
              + Adult
            </button>
            <button
              type="button"
              onClick={() => voice.addGuest('kid')}
              className="cursor-pointer rounded-full border border-dashed border-orange-200/20 px-2 py-0.5 text-[10.5px] text-[#faf3e8]/55 hover:border-sky-300/50 hover:text-[#faf3e8]"
            >
              + Kid
            </button>
          </div>

          {banner && (
            <div className="mx-auto mt-3 w-full max-w-4xl px-6">
              <div className="flex items-center gap-2.5 rounded-2xl border border-[#e86f42]/25 bg-[#241814]/90 px-4 py-2 text-xs text-[#faf3e8]/90 sm:text-sm">
                <Info className="h-4 w-4 shrink-0 text-[#f0b443]" aria-hidden="true" />
                <span>{banner}</span>
              </div>
            </div>
          )}
        </>
      )}

      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-6 py-4 lg:flex-row">
        {table.stage === 'sent' ? (
          <section
            aria-label="Order ready"
            data-stage="sent"
            className="burger-card mx-auto my-auto w-full max-w-lg rounded-3xl border border-[#f0b443]/30 bg-[#241814] p-7 shadow-[0_24px_70px_rgba(0,0,0,0.55)]"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#4ade80]/15 text-[#4ade80]">
                <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
              </div>
              <div>
                <h1 className="font-display text-2xl font-semibold text-[#faf3e8]">Table Order #{voice.orderNumber} Ready</h1>
                <p className="text-xs text-[#faf3e8]/55">
                  {table.guests.length > 0 ? `${table.guests.length} guests · ` : ''}Show this to your server · You pay at the table
                </p>
              </div>
            </div>

            {hasFilters && (
              <div className="mt-4 rounded-xl border border-[#f0b443]/30 bg-[#f0b443]/10 px-3.5 py-2 text-xs text-[#f0b443]">
                <strong>Kitchen Dietary Note:</strong>{' '}
                {[...table.rules.map((r) => tagLabel(menu.dietaryRules, r)), ...table.avoid.map((a) => `No ${tagLabel(menu.allergens, a)}`)].join(' · ')}
              </div>
            )}

            <div className="my-5 space-y-4 border-y border-orange-200/10 py-4">
              {receiptGroups.map((group) => (
                <div key={group.id}>
                  <div className="mb-1.5 text-[11px] font-semibold tracking-wide text-[#e86f42] uppercase">{group.label}</div>
                  <div className="space-y-2 pl-2">
                    {table.order
                      .filter((l) => l.guestId === group.id)
                      .map((line) => {
                        const changes = lineChanges(menu, line);
                        return (
                          <div key={line.id} className="flex items-start justify-between gap-3">
                            <div>
                              <div className="text-sm font-semibold text-[#faf3e8]">
                                {line.quantity}× {itemById(menu, line.itemId).name}
                              </div>
                              {changes.length > 0 && <div className="text-xs text-[#faf3e8]/55">{changes.join(' · ')}</div>}
                            </div>
                            <span className="font-mono-tech text-xs text-[#faf3e8]/80">{formatMoney(menu, linePrice(menu, line))}</span>
                          </div>
                        );
                      })}
                  </div>
                </div>
              ))}
            </div>

            <div className="mb-6 flex items-baseline justify-between">
              <span className="text-sm text-[#faf3e8]/65">Total</span>
              <span className="font-mono-tech text-xl font-semibold text-[#f0b443]">{formatMoney(menu, total)}</span>
            </div>

            <button
              type="button"
              onClick={voice.clearOrder}
              className="w-full cursor-pointer rounded-full bg-[#faf3e8] py-3 text-sm font-semibold text-[#1a1210] hover:opacity-90"
            >
              Start New Table Order
            </button>
          </section>
        ) : (
          <>
            <div className="flex-1 space-y-5">
              {menu.sections.map((section) => (
                <section key={section.id} aria-label={section.name}>
                  <h2 className="mb-2.5 text-xs font-semibold tracking-wider text-[#f0b443]/80 uppercase">{section.name}</h2>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {menu.items
                      .filter((item) => item.section === section.id)
                      .map((item) => {
                        const reasons = exclusionReasons(menu, item, table.rules, table.avoid);
                        const safe = reasons.length === 0;
                        const inOrder = table.order.filter((l) => l.itemId === item.id).reduce((sum, l) => sum + l.quantity, 0);
                        return (
                          <div
                            key={item.id}
                            data-item={item.id}
                            data-excluded={!safe}
                            role="button"
                            tabIndex={0}
                            aria-label={`${item.name}, show ingredients`}
                            onClick={() => voice.inspect(item.id)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                voice.inspect(item.id);
                              }
                            }}
                            className={`group relative flex cursor-pointer items-center gap-3.5 rounded-2xl border p-3 transition-all ${
                              safe
                                ? 'border-orange-200/10 bg-white/[0.025] hover:border-[#e86f42]/50 hover:bg-[#241814]'
                                : 'border-red-500/20 bg-black/25 opacity-45 grayscale-[40%]'
                            }`}
                          >
                            <img src={`/photos/${item.photo}`} alt={item.name} className="burger-photo-blend h-20 w-20 shrink-0 object-contain" draggable={false} />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-baseline justify-between gap-2">
                                <h3 className="truncate text-sm font-semibold text-[#faf3e8]">{item.name}</h3>
                                <span className="font-mono-tech text-xs text-[#f0b443]">{formatMoney(menu, item.price)}</span>
                              </div>
                              <p className="mt-0.5 line-clamp-2 text-[11.5px] text-[#faf3e8]/55">{item.description}</p>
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
                                  <span className="text-[10px] text-[#faf3e8]/40">Tap for ingredients</span>
                                )}
                                {safe && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      voice.addItem(item.id);
                                    }}
                                    aria-label={`Add ${item.name}`}
                                    className="ml-auto inline-flex cursor-pointer items-center gap-1 rounded-full border border-[#e86f42]/40 bg-[#e86f42]/15 px-2.5 py-0.5 text-[10.5px] font-medium text-[#faf3e8] hover:bg-[#e86f42]/30"
                                  >
                                    <Plus className="h-2.5 w-2.5" aria-hidden="true" />
                                    {inOrder > 0 ? `In Order (${inOrder})` : 'Add'}
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                  </div>
                </section>
              ))}
            </div>

            {table.order.length > 0 && (
              <aside aria-label="Table order" className="flex w-full shrink-0 flex-col gap-4 lg:w-[340px]">
                <div className="rounded-3xl border border-orange-200/14 bg-[#241814] p-4">
                  <div className="mb-3 flex items-center justify-between">
                    <h2 className="text-sm font-semibold text-[#faf3e8]">Table Order</h2>
                    <span className="font-mono-tech text-xs text-[#f0b443]">{formatMoney(menu, total)}</span>
                  </div>

                  <div className="space-y-3">
                    {table.order.map((line) => {
                      const item = itemById(menu, line.itemId);
                      const flash = line.flash ?? [];
                      return (
                        <div
                          key={line.id}
                          data-line={line.itemId}
                          className={`rounded-2xl border p-3 ${line.id === table.focusLineId ? 'border-[#e86f42]/40 bg-black/30' : 'border-orange-200/10 bg-black/25'}`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-[#faf3e8]">
                              {line.quantity}× {item.shortName}
                            </span>
                            <button
                              type="button"
                              onClick={() => voice.removeLine(line.id)}
                              aria-label={`Remove ${item.name}`}
                              className="cursor-pointer text-[#faf3e8]/45 hover:text-[#faf3e8]"
                            >
                              <X className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </div>

                          {table.guests.length > 0 && (
                            <select
                              aria-label={`Assign ${item.name} to guest`}
                              value={line.guestId}
                              onChange={(e) => voice.assignLine(line.id, e.target.value)}
                              className="mt-1.5 w-full rounded-lg border border-orange-200/12 bg-[#1a1210] px-2 py-1 text-[10.5px] font-medium text-[#f0b443] focus:outline-none"
                            >
                              {assignees.map((a) => (
                                <option key={a.id} value={a.id}>
                                  For: {a.label}
                                </option>
                              ))}
                            </select>
                          )}

                          {Object.keys(item.options ?? {}).map((groupId, groupIndex) => {
                            const group = groupById(menu, groupId);
                            if (!group) return null;
                            const on = groupIndex === 0 ? 'bg-[#e86f42] text-[#1a1210]' : 'bg-[#f0b443] text-[#1a1210]';
                            return (
                              <div key={groupId} className="mt-1.5 flex items-center gap-1" role="group" aria-label={`${group.label} for ${item.name}`}>
                                {group.choices.map((choice) => {
                                  const chosen = line.options[groupId] === choice.id;
                                  return (
                                    <button
                                      key={choice.id}
                                      type="button"
                                      aria-pressed={chosen}
                                      onClick={() => voice.setOption(line.id, groupId, choice.id)}
                                      className={`flex-1 cursor-pointer rounded-full py-0.5 text-[10px] font-medium transition-colors ${
                                        chosen ? `${on} ${flash.includes(groupId) ? 'ring-2 ring-[#faf3e8]/60' : ''}` : 'bg-white/[0.04] text-[#faf3e8]/55 hover:text-[#faf3e8]'
                                      }`}
                                    >
                                      {choice.short ?? choice.label}
                                    </button>
                                  );
                                })}
                              </div>
                            );
                          })}

                          {offeredExtras(item).map((extraId) => {
                            const on = line.extras.includes(extraId);
                            const label = extraLabel(menu, extraId);
                            return (
                              <div key={extraId} className="mt-1.5 flex items-center gap-1" role="group" aria-label={`${label} for ${item.name}`}>
                                <button
                                  type="button"
                                  aria-pressed={on}
                                  onClick={() => !on && voice.toggleExtra(line.id, extraId)}
                                  className={`flex-1 cursor-pointer rounded-full py-0.5 text-[10px] font-medium ${on ? 'bg-white/20 text-[#faf3e8]' : 'bg-white/[0.04] text-[#faf3e8]/45'}`}
                                >
                                  With {label}
                                </button>
                                <button
                                  type="button"
                                  aria-pressed={!on}
                                  onClick={() => on && voice.toggleExtra(line.id, extraId)}
                                  className={`flex-1 cursor-pointer rounded-full py-0.5 text-[10px] font-medium ${!on ? 'bg-[#4ade80]/25 text-[#4ade80]' : 'bg-white/[0.04] text-[#faf3e8]/45'}`}
                                >
                                  No {label}
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    onClick={voice.finishOrder}
                    className="mt-4 flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-full bg-[#e86f42] py-2.5 text-xs font-semibold text-[#1a1210] hover:opacity-90"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    I&apos;m Done · {formatMoney(menu, total)}
                  </button>
                </div>
              </aside>
            )}
          </>
        )}
      </main>

      {inspected && table.stage !== 'sent' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="spotlight-dish-title"
          onClick={() => voice.inspect(null)}
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4 pb-24 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="burger-card w-full max-w-xl rounded-3xl border border-[#e86f42]/35 bg-[#221612] p-6 shadow-[0_32px_90px_rgba(0,0,0,0.75)]"
          >
            <div className="flex items-center gap-4">
              <img
                src={`/photos/${inspected.photo}`}
                alt={inspected.name}
                className="burger-photo-blend h-24 w-24 shrink-0 object-contain sm:h-28 sm:w-28"
                draggable={false}
              />
              <div className="min-w-0 flex-1">
                <div className="text-[11px] font-semibold tracking-wider text-[#e86f42] uppercase">Visual Ingredient &amp; Allergy Breakdown</div>
                <h2 id="spotlight-dish-title" className="font-display text-2xl font-semibold text-[#faf3e8]">
                  {inspected.name}
                </h2>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#faf3e8]/60">
                  <span className="font-mono-tech text-[#f0b443]">{formatMoney(menu, inspected.price)}</span>
                  {inspected.options?.spice && (
                    <>
                      <span>·</span>
                      <span className="inline-flex items-center gap-0.5">
                        <Flame className="h-3 w-3 text-[#e86f42]" aria-hidden="true" />
                        {choiceLabel(menu, 'spice', inspected.options.spice)}
                      </span>
                    </>
                  )}
                  {inspected.calories && (
                    <>
                      <span>·</span>
                      <span>{inspected.calories} cal</span>
                    </>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => voice.inspect(null)}
                aria-label="Close ingredient breakdown"
                className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full bg-white/[0.06] text-[#faf3e8]/70 hover:text-[#faf3e8]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {(inspected.ingredients ?? []).length > 0 && (
              <div className="mt-5">
                <div className="mb-2 text-[11px] font-semibold tracking-wide text-[#faf3e8]/55 uppercase">Every Ingredient Inside</div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {(inspected.ingredients ?? []).map((ingredient) => {
                    const visual = ingredientVisual(ingredient);
                    return (
                      <div
                        key={ingredient}
                        className={`flex items-center gap-2.5 rounded-xl border p-2.5 ${visual.alert ? 'border-red-400/35 bg-red-500/12' : 'border-orange-200/10 bg-black/25'}`}
                      >
                        <span className="text-xl leading-none" aria-hidden="true">
                          {visual.icon}
                        </span>
                        <div className="min-w-0">
                          <div className="truncate text-[11.5px] font-medium text-[#faf3e8]/90">{ingredient}</div>
                          {visual.alert && <div className="text-[9.5px] font-semibold text-red-300 uppercase">⚠ {visual.alert}</div>}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {(inspected.tags ?? []).length + (inspected.allergens ?? []).length > 0 && (
              <div className="mt-4 flex flex-wrap gap-1.5">
                {(inspected.allergens ?? []).map((allergen) => (
                  <span
                    key={allergen}
                    data-allergen={allergen}
                    className="rounded-full border border-red-400/35 bg-red-500/15 px-2.5 py-0.5 text-[10.5px] font-medium text-red-200"
                  >
                    ⚠ Contains {tagLabel(menu.allergens, allergen)}
                  </span>
                ))}
                {(inspected.tags ?? []).map((tag) => (
                  <span
                    key={tag}
                    className="rounded-full border border-[#4ade80]/25 bg-[#4ade80]/10 px-2.5 py-0.5 text-[10.5px] font-medium text-[#4ade80]"
                  >
                    ✓ {tag}
                  </span>
                ))}
              </div>
            )}

            {inspected.note && <p className="mt-3 text-xs text-[#faf3e8]/60">{inspected.note}</p>}

            <div className="mt-5 flex flex-wrap items-center gap-2.5 border-t border-orange-200/10 pt-4">
              {table.guests.length > 0 && (
                <select
                  aria-label="Choose who this dish is for"
                  value={table.activeGuestId}
                  onChange={(e) => voice.setActiveGuest(e.target.value)}
                  className="rounded-full border border-orange-200/15 bg-black/35 px-3 py-2 text-xs text-[#f0b443] focus:outline-none"
                >
                  {assignees.map((a) => (
                    <option key={a.id} value={a.id}>
                      For: {a.label}
                    </option>
                  ))}
                </select>
              )}
              <button
                type="button"
                onClick={() => voice.inspect(null)}
                className="flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-full border border-orange-200/15 bg-white/[0.04] py-2.5 text-xs font-semibold text-[#faf3e8]/80 hover:bg-white/[0.08]"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                No, Skip This
              </button>
              <button
                type="button"
                onClick={() => {
                  voice.addItem(inspected.id);
                  voice.inspect(null);
                }}
                className="flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-full bg-[#e86f42] py-2.5 text-xs font-semibold text-[#1a1210] hover:opacity-90"
              >
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                Yes, Add for {assigneeLabel(table.activeGuestId)}
              </button>
            </div>
          </div>
        </div>
      )}

      <footer className="sticky bottom-0 z-50 pb-6 pt-2">
        <VoiceBar voice={voice} accent="#e86f42" surface="#241814" placeholder='Try: "3 adults and 1 kid, one is halal"' />
      </footer>
    </div>
  );
}
