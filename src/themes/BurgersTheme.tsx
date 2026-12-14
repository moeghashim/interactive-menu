import { CheckCircle2, Flame, MessageSquareQuote, Minus, Plus, Sparkles, Star, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { formatMoney, itemById, sectionsOfKind, type MenuFile, type MenuItem } from '../../shared/menuFile';
import { lineChanges, linePrice, orderTotal } from '../../shared/order';
import { BurgerCard } from '../components/BurgerCard';
import { ReviewSpotlightModal } from '../components/ReviewSpotlightModal';
import { ThemeHeader } from '../components/ThemeHeader';
import { VoiceBar } from '../components/VoiceBar';
import { useMenuVoice } from '../hooks/useMenuVoice';

const photo = (item: MenuItem) => `/photos/${item.photo}`;

export function BurgersTheme({ menu }: { menu: MenuFile }) {
  const voice = useMenuVoice(menu);
  const [reviewItemId, setReviewItemId] = useState<string | null>(null);
  const [tickerIdx, setTickerIdx] = useState(0);

  const featured = sectionsOfKind(menu, 'featured').flatMap((s) => menu.items.filter((i) => i.section === s.id));
  const strips = menu.sections
    .filter((s) => s.kind !== 'featured')
    .map((section) => ({ section, items: menu.items.filter((i) => i.section === section.id) }));
  const isFeatured = (itemId: string) => featured.some((i) => i.id === itemId);
  const raveFeed = featured.flatMap((item) => (item.buzz?.reviews ?? []).map((review) => ({ item, ...review })));

  useEffect(() => {
    if (raveFeed.length < 2) return;
    const id = window.setInterval(() => setTickerIdx((i) => (i + 1) % raveFeed.length), 4200);
    return () => window.clearInterval(id);
  }, [raveFeed.length]);

  const { table } = voice;
  const total = orderTotal(menu, table.order);
  const hasItems = table.order.length > 0;
  const featuredLines = table.order.filter((l) => isFeatured(l.itemId));
  const otherLines = table.order.filter((l) => !isFeatured(l.itemId));
  const rave = raveFeed[tickerIdx % Math.max(1, raveFeed.length)];
  const avgRating = featured.length
    ? featured.reduce((sum, i) => sum + (i.buzz?.rating ?? 0), 0) / featured.filter((i) => i.buzz).length
    : 0;

  return (
    <div className="flex min-h-screen flex-col bg-[#161311] text-[#f6f0e6]">
      <div aria-live="polite" aria-atomic="true" className="visually-hidden">
        {voice.announcement}
      </div>

      <ThemeHeader
        voice={voice}
        activeClass="bg-[#e5a438]/20 text-[#e5a438]"
        brand={
          <span className="font-display text-lg font-semibold tracking-tight text-[#f6f0e6]">
            {menu.restaurant.brand ?? menu.restaurant.name}
          </span>
        }
      />

      <main className="flex flex-1 flex-col items-center justify-center px-6 py-6">
        {table.stage === 'sent' ? (
          <section
            aria-label="Order ready"
            data-stage="sent"
            className="burger-card w-full max-w-lg rounded-3xl border border-[#4ade80]/25 bg-[#1d1916] p-7 shadow-[0_24px_70px_rgba(0,0,0,0.55)]"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#4ade80]/15 text-[#4ade80]">
                <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
              </div>
              <div>
                <h1 className="font-display text-2xl font-semibold text-[#f6f0e6]">Order #{voice.orderNumber} Ready</h1>
                <p className="text-xs text-[#f6f0e6]/55">Show this to your server · You pay at the counter</p>
              </div>
            </div>

            <div className="my-5 space-y-3 border-y border-white/10 py-4">
              {table.order.map((line) => {
                const item = itemById(menu, line.itemId);
                const changes = lineChanges(menu, line);
                return (
                  <div key={line.id} className="flex items-start justify-between gap-3">
                    <div>
                      <div className="text-sm font-semibold text-[#f6f0e6]">
                        {line.quantity > 1 ? `${line.quantity}× ` : ''}
                        {item.name}
                      </div>
                      {changes.length > 0 && (
                        <div className="mt-0.5 text-xs text-[#f6f0e6]/55">{changes.join(' · ')}</div>
                      )}
                    </div>
                    <span className="font-mono-tech text-xs text-[#f6f0e6]/80">{formatMoney(menu, linePrice(menu, line))}</span>
                  </div>
                );
              })}
            </div>

            <div className="mb-6 flex items-baseline justify-between">
              <span className="text-sm font-medium text-[#f6f0e6]/65">Total</span>
              <span className="font-mono-tech text-xl font-semibold text-[#e5a438]">{formatMoney(menu, total)}</span>
            </div>

            <button
              type="button"
              onClick={voice.clearOrder}
              className="w-full cursor-pointer rounded-full bg-[#f6f0e6] py-3 text-sm font-semibold text-[#161311] transition-opacity hover:opacity-90"
            >
              Start New Order
            </button>
          </section>
        ) : !hasItems ? (
          <section className="flex max-w-3xl flex-col items-center text-center">
            <h1 className="font-display text-3xl font-semibold tracking-[-0.02em] text-[#f6f0e6] sm:text-5xl">
              {menu.restaurant.headline}
            </h1>
            <p className="mt-3 max-w-xl text-sm text-[#f6f0e6]/55 sm:text-[15px]">{menu.restaurant.subheadline}</p>

            <div className="mt-7 grid w-full grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {featured.map((item) => {
                const buzz = item.buzz;
                return (
                  <div
                    key={item.id}
                    role="button"
                    tabIndex={0}
                    data-item={item.id}
                    onClick={() => voice.addItem(item.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        voice.addItem(item.id);
                      }
                    }}
                    className="group relative flex h-full cursor-pointer flex-col items-center rounded-2xl border border-white/[0.08] bg-white/[0.025] p-3.5 text-center transition-all hover:border-[#e5a438]/45 hover:bg-white/[0.05]"
                  >
                    {buzz && (
                      <div className="mb-2 flex w-full items-center justify-between gap-1.5">
                        {buzz.badge ? (
                          <span className="inline-flex min-w-0 items-center gap-1 rounded-full border border-[#e5a438]/30 bg-[#e5a438]/12 px-2 py-0.5 text-[10px] font-semibold text-[#e5a438]">
                            <Sparkles className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                            <span className="truncate">{buzz.badge}</span>
                          </span>
                        ) : (
                          <span />
                        )}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setReviewItemId(item.id);
                          }}
                          aria-label={`Read reviews for ${item.name}`}
                          className="inline-flex shrink-0 cursor-pointer items-center gap-0.5 rounded-full border border-white/12 bg-black/40 px-2 py-0.5 text-[10.5px] font-semibold text-[#f6f0e6] transition-colors hover:border-[#e5a438]/60 hover:text-[#e5a438]"
                        >
                          <Star className="h-2.5 w-2.5 fill-[#e5a438] text-[#e5a438]" aria-hidden="true" />
                          <span>{buzz.rating.toFixed(1)}</span>
                        </button>
                      </div>
                    )}

                    <div className="mb-1.5 h-24 w-24 sm:h-28 sm:w-28">
                      <img
                        src={photo(item)}
                        alt={item.name}
                        className="burger-photo-blend h-full w-full object-contain transition-transform duration-300 group-hover:scale-105"
                        draggable={false}
                      />
                    </div>

                    <div className="flex flex-wrap items-baseline justify-center gap-x-1.5 gap-y-0.5">
                      <span className="text-[14px] font-semibold text-[#f6f0e6]">{item.name}</span>
                      <span className="font-mono-tech text-[11px] text-[#e5a438]/85">{formatMoney(menu, item.price)}</span>
                    </div>

                    <p className="mt-1.5 mb-3 line-clamp-2 text-[11px] italic leading-snug text-[#f6f0e6]/72">
                      “{buzz?.quote ?? item.description}”
                    </p>

                    {buzz && (
                      <div className="mt-auto flex w-full items-center justify-between gap-2 border-t border-white/[0.07] pt-2.5 text-[10.5px]">
                        <span className="inline-flex items-center gap-1 text-[#f6f0e6]/50">
                          {buzz.orderedToday !== undefined && (
                            <>
                              <Flame className="h-3 w-3 text-[#e5a438]" aria-hidden="true" />
                              {buzz.orderedToday} today
                            </>
                          )}
                        </span>
                        {buzz.reviews?.length ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setReviewItemId(item.id);
                            }}
                            className="inline-flex cursor-pointer items-center gap-1 font-semibold text-[#e5a438]/90 hover:text-[#e5a438]"
                          >
                            <MessageSquareQuote className="h-3 w-3" aria-hidden="true" />
                            Read raves
                          </button>
                        ) : null}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {strips.map(({ section, items }) => (
              <div key={section.id} className="mt-2.5 flex flex-wrap items-center justify-center gap-2.5 first-of-type:mt-5">
                <span className="text-xs text-[#f6f0e6]/40">{section.name}:</span>
                {items.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    data-item={item.id}
                    title={item.buzz?.quote ? `${item.buzz.badge ?? ''} — "${item.buzz.quote}"` : item.description}
                    onClick={() => voice.addItem(item.id)}
                    className="flex cursor-pointer items-center gap-2 rounded-full border border-white/10 bg-white/[0.025] py-1 pr-3 pl-1.5 text-xs text-[#f6f0e6]/85 transition-colors hover:border-[#e5a438]/45 hover:text-[#f6f0e6]"
                  >
                    <img src={photo(item)} alt={item.name} className="h-6 w-6 rounded-full object-cover" draggable={false} />
                    <span>{item.name}</span>
                    {item.buzz && (
                      <span className="inline-flex items-center gap-0.5 text-[10.5px] font-medium text-[#e5a438]">
                        <Star className="h-2.5 w-2.5 fill-[#e5a438]" aria-hidden="true" />
                        {item.buzz.rating.toFixed(1)}
                      </span>
                    )}
                    <span className="font-mono-tech text-[10.5px] text-[#f6f0e6]/45">{formatMoney(menu, item.price)}</span>
                  </button>
                ))}
              </div>
            ))}

            {rave && (
              <button
                type="button"
                onClick={() => setReviewItemId(rave.item.id)}
                className="mt-5 inline-flex max-w-2xl cursor-pointer items-center gap-2 rounded-full border border-[#e5a438]/25 bg-[#1d1814]/90 px-4 py-1.5 text-xs text-[#f6f0e6]/85 transition-colors hover:border-[#e5a438]/55"
              >
                <span className="inline-flex shrink-0 items-center gap-1 font-semibold text-[#e5a438]">
                  <Star className="h-3 w-3 fill-[#e5a438]" aria-hidden="true" />
                  {avgRating.toFixed(1)}/5
                </span>
                <span className="truncate italic text-[#f6f0e6]/90">“{rave.quote}”</span>
                <span className="hidden shrink-0 text-[11px] text-[#f6f0e6]/45 sm:inline">
                  — {rave.author} on <strong className="font-medium text-[#e5a438]/90">{rave.item.name}</strong>
                </span>
              </button>
            )}
          </section>
        ) : (
          <section aria-label="Current order" className="flex w-full max-w-[1260px] flex-col items-center">
            <h1 className="visually-hidden">Your Order</h1>

            <div className="flex w-full flex-wrap items-start justify-center gap-x-6 gap-y-10 sm:gap-x-9">
              {featuredLines.map((line, idx) => (
                <BurgerCard
                  key={line.id}
                  menu={menu}
                  line={line}
                  index={idx}
                  isFocused={line.id === table.focusLineId}
                  onSetOption={voice.setOption}
                  onToggleExtra={voice.toggleExtra}
                  onRemove={voice.removeLine}
                  onChangeQuantity={voice.changeQuantity}
                  onInspectReviews={setReviewItemId}
                />
              ))}

              {otherLines.map((line) => {
                const item = itemById(menu, line.itemId);
                const flashed = Boolean(line.flash?.length);
                return (
                  <article
                    key={line.id}
                    aria-label={`${item.name}, quantity ${line.quantity}`}
                    className="burger-card group relative flex w-[184px] shrink-0 flex-col items-center select-none"
                  >
                    <button
                      type="button"
                      onClick={() => voice.removeLine(line.id)}
                      aria-label={`Remove ${item.name}`}
                      className="absolute top-1 right-1 z-10 flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border border-white/10 bg-[#231d19]/90 text-[#f6f0e6]/60 opacity-0 transition-opacity hover:border-white/25 hover:text-[#f6f0e6] focus-visible:opacity-100 group-hover:opacity-100"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <div className="relative mb-2 flex h-[156px] w-[156px] items-center justify-center sm:h-[168px] sm:w-[168px]">
                      <img src={photo(item)} alt={item.name} className="burger-photo-blend h-full w-full object-contain" draggable={false} />
                    </div>
                    <div className="mb-2.5 flex items-baseline gap-2">
                      <h2 className={`text-[16px] font-semibold transition-colors ${flashed ? 'text-[#e5a438]' : 'text-[#f6f0e6]'}`}>
                        {item.name}
                      </h2>
                      <span className="font-mono-tech text-[11px] text-[#f6f0e6]/42">{formatMoney(menu, linePrice(menu, line))}</span>
                    </div>
                    <div className="flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.03] px-2 py-1">
                      <button
                        type="button"
                        onClick={() => voice.changeQuantity(line.id, -1)}
                        aria-label={`Decrease ${item.name} quantity`}
                        className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-full text-[#f6f0e6]/70 hover:bg-white/10 hover:text-[#f6f0e6]"
                      >
                        <Minus className="h-3 w-3" aria-hidden="true" />
                      </button>
                      <span className="font-mono-tech min-w-[20px] text-center text-xs font-medium text-[#f6f0e6]">{line.quantity}</span>
                      <button
                        type="button"
                        onClick={() => voice.changeQuantity(line.id, 1)}
                        aria-label={`Increase ${item.name} quantity`}
                        className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-full text-[#f6f0e6]/70 hover:bg-white/10 hover:text-[#f6f0e6]"
                      >
                        <Plus className="h-3 w-3" aria-hidden="true" />
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>

            <div className="mt-9 flex flex-wrap items-center justify-center gap-2 text-xs text-[#f6f0e6]/50">
              <span className="text-[#f6f0e6]/35">Add:</span>
              {[featured, ...strips.map((s) => s.items)].map((group, index) => (
                <span key={index} className="contents">
                  {index > 0 && <span className="mx-1 h-3 w-px bg-white/12" aria-hidden="true" />}
                  {group.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => voice.addItem(item.id)}
                      className="cursor-pointer rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1 text-[11.5px] text-[#f6f0e6]/70 transition-colors hover:border-[#e5a438]/40 hover:text-[#f6f0e6]"
                    >
                      + {item.shortName}
                    </button>
                  ))}
                </span>
              ))}
              <span className="mx-1 h-3 w-px bg-white/12" aria-hidden="true" />
              <button
                type="button"
                onClick={voice.finishOrder}
                className="flex cursor-pointer items-center gap-1.5 rounded-full bg-[#e5a438] px-4 py-1.5 text-xs font-semibold text-[#161311] transition-opacity hover:opacity-90"
              >
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                I&apos;m Done · {formatMoney(menu, total)}
              </button>
            </div>
          </section>
        )}
      </main>

      <footer className="sticky bottom-0 z-50 pb-7 pt-2">
        <VoiceBar voice={voice} accent="#e5a438" surface="#1e1a17" placeholder={`Try: "${featured[0]?.name ?? 'Two of your best'}, and what's in it?"`} />
      </footer>

      <ReviewSpotlightModal menu={menu} itemId={reviewItemId} onClose={() => setReviewItemId(null)} onAdd={voice.addItem} />
    </div>
  );
}
