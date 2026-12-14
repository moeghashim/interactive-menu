import { CheckCircle2, Coffee } from 'lucide-react';
import { formatMoney, itemById, type MenuFile } from '../../shared/menuFile';
import { lineChanges, linePrice, orderTotal } from '../../shared/order';
import { CafeDrinkCard } from '../components/CafeDrinkCard';
import { ThemeHeader } from '../components/ThemeHeader';
import { VoiceBar } from '../components/VoiceBar';
import { useMenuVoice } from '../hooks/useMenuVoice';

export function CafeTheme({ menu }: { menu: MenuFile }) {
  const voice = useMenuVoice(menu);
  const { table } = voice;
  const total = orderTotal(menu, table.order);
  const staffLabel = menu.restaurant.staffLabel ?? 'Staff';
  const staffLine = voice.staffMessage ?? voice.reply;

  return (
    <div className="flex min-h-screen flex-col bg-[#11221c] text-[#f5f2ea]">
      <div aria-live="polite" aria-atomic="true" className="visually-hidden">
        {voice.announcement}
      </div>

      <ThemeHeader
        voice={voice}
        activeClass="bg-[#7dd3a8]/22 text-[#7dd3a8]"
        brand={
          <span className="font-display flex items-center gap-2 text-lg font-semibold tracking-tight text-[#f5f2ea]">
            <Coffee className="h-4 w-4 text-[#7dd3a8]" aria-hidden="true" />
            {menu.restaurant.brand ?? menu.restaurant.name}
          </span>
        }
      />

      {staffLine && (
        <div className="mx-auto mt-3 w-full max-w-2xl px-6">
          <div
            data-speaking={voice.staffSpeaking}
            className={`flex items-center gap-3 rounded-2xl border px-4 py-2.5 transition-colors ${
              voice.staffSpeaking ? 'border-[#7dd3a8]/45 bg-[#173128]' : 'border-emerald-200/10 bg-[#152a23]/80'
            }`}
          >
            <span
              className={`flex h-7 shrink-0 items-center rounded-full px-2.5 text-[10.5px] font-semibold tracking-wide uppercase ${
                voice.staffSpeaking ? 'bg-[#7dd3a8] text-[#11221c]' : 'bg-[#7dd3a8]/15 text-[#7dd3a8]'
              }`}
            >
              {staffLabel}
            </span>
            <p className="text-sm text-[#f5f2ea]/90">{staffLine}</p>
          </div>
        </div>
      )}

      <main className="flex flex-1 flex-col items-center justify-center px-6 py-6">
        {table.stage === 'sent' ? (
          <section
            aria-label="Order ready"
            data-stage="sent"
            className="burger-card w-full max-w-lg rounded-3xl border border-[#7dd3a8]/30 bg-[#162d25] p-7 shadow-[0_24px_70px_rgba(0,0,0,0.45)]"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#7dd3a8]/15 text-[#7dd3a8]">
                <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
              </div>
              <div>
                <h1 className="font-display text-2xl font-semibold text-[#f5f2ea]">Order #{voice.orderNumber} Ready</h1>
                <p className="text-xs text-[#f5f2ea]/55">Show this to the {staffLabel.toLowerCase()} · You pay at the counter</p>
              </div>
            </div>

            <div className="my-5 space-y-3 border-y border-emerald-200/12 py-4">
              {table.order.map((line) => {
                const changes = lineChanges(menu, line);
                return (
                  <div key={line.id} className="flex items-start justify-between gap-3">
                    <div>
                      <div className="text-sm font-semibold text-[#f5f2ea]">
                        {line.quantity > 1 ? `${line.quantity}× ` : ''}
                        {itemById(menu, line.itemId).name}
                      </div>
                      {changes.length > 0 && <div className="mt-0.5 text-xs text-[#f5f2ea]/55">{changes.join(' · ')}</div>}
                    </div>
                    <span className="font-mono-tech text-xs text-[#f5f2ea]/80">{formatMoney(menu, linePrice(menu, line))}</span>
                  </div>
                );
              })}
            </div>

            <div className="mb-6 flex items-baseline justify-between text-base font-semibold text-[#f5f2ea]">
              <span>Total</span>
              <span className="font-mono-tech text-xl text-[#e8c47a]">{formatMoney(menu, total)}</span>
            </div>

            <button
              type="button"
              onClick={voice.clearOrder}
              className="w-full cursor-pointer rounded-full bg-[#f5f2ea] py-3 text-sm font-semibold text-[#11221c] transition-opacity hover:opacity-90"
            >
              Start New Order
            </button>
          </section>
        ) : table.order.length === 0 ? (
          <section className="flex max-w-4xl flex-col items-center text-center">
            <h1 className="font-display text-3xl font-semibold tracking-[-0.02em] text-[#f5f2ea] sm:text-5xl">{menu.restaurant.headline}</h1>
            <p className="mt-3 max-w-xl text-sm text-[#f5f2ea]/55">{menu.restaurant.subheadline}</p>

            <div className="mt-9 grid w-full grid-cols-2 gap-3.5 sm:grid-cols-5">
              {menu.items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  data-item={item.id}
                  onClick={() => voice.addItem(item.id)}
                  className="group flex cursor-pointer flex-col items-center rounded-2xl border border-emerald-200/10 bg-white/[0.025] p-3 text-center transition-all hover:border-[#7dd3a8]/45 hover:bg-white/[0.05]"
                >
                  <div className="mb-2 h-24 w-24">
                    <img
                      src={`/photos/${item.photo}`}
                      alt={item.name}
                      className="burger-photo-blend h-full w-full object-contain transition-transform duration-300 group-hover:scale-105"
                      draggable={false}
                    />
                  </div>
                  <span className="text-[13.5px] font-semibold text-[#f5f2ea]">{item.name}</span>
                  <span className="font-mono-tech mt-0.5 text-[11px] text-[#f5f2ea]/45">{formatMoney(menu, item.price)}</span>
                </button>
              ))}
            </div>
          </section>
        ) : (
          <section aria-label="Current order" className="flex w-full max-w-[1260px] flex-col items-center">
            <h1 className="visually-hidden">Your Order</h1>
            <div className="flex w-full flex-wrap items-start justify-center gap-x-6 gap-y-10 sm:gap-x-9">
              {table.order.map((line, idx) => (
                <CafeDrinkCard
                  key={line.id}
                  menu={menu}
                  line={line}
                  index={idx}
                  isFocused={line.id === table.focusLineId}
                  onSetOption={voice.setOption}
                  onRemove={voice.removeLine}
                />
              ))}
            </div>

            <div className="mt-9 flex flex-wrap items-center justify-center gap-2 text-xs text-[#f5f2ea]/55">
              <span className="text-[#f5f2ea]/35">Add:</span>
              {menu.items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => voice.addItem(item.id)}
                  className="cursor-pointer rounded-full border border-emerald-200/12 bg-white/[0.03] px-2.5 py-1 text-[11.5px] text-[#f5f2ea]/75 hover:border-[#7dd3a8]/45 hover:text-[#f5f2ea]"
                >
                  + {item.shortName}
                </button>
              ))}
              <span className="mx-1 h-3 w-px bg-emerald-200/15" aria-hidden="true" />
              <button
                type="button"
                onClick={voice.finishOrder}
                className="flex cursor-pointer items-center gap-1.5 rounded-full bg-[#7dd3a8] px-4 py-1.5 text-xs font-semibold text-[#11221c] transition-opacity hover:opacity-90"
              >
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                I&apos;m Done · {formatMoney(menu, total)}
              </button>
            </div>
          </section>
        )}
      </main>

      <footer className="pb-7 pt-2">
        <VoiceBar
          voice={voice}
          accent="#7dd3a8"
          surface="#162d25"
          placeholder={`Try: "${menu.items[0]?.name ?? 'A drink'}, and I'm done"`}
        />
      </footer>
    </div>
  );
}
