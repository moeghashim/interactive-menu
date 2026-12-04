import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Flame,
  MessageSquareQuote,
  Minus,
  Play,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Square,
  Star,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  BUN_LABELS,
  BURGER_BUZZ,
  BURGER_MENU,
  BURGER_MENU_LIST,
  CHEESE_LABELS,
  DEMO_LANGUAGE_ORDER,
  DRINKS_LIST,
  HEAT_LABELS,
  MULTILINGUAL_DEMOS,
  PATTY_LABELS,
  SIDES_LIST,
  SIDES_MENU,
  SIDE_BUZZ,
  TOPPING_LABELS,
  getItemPrice,
  type BurgerMenuId,
} from '../shared/menu';
import { BurgerCard } from './components/BurgerCard';
import { ReviewSpotlightModal } from './components/ReviewSpotlightModal';
import { SettingsModal } from './components/SettingsModal';
import { VoiceBar } from './components/VoiceBar';
import { useVoiceOrdering, type GeminiLiveModel } from './hooks/useVoiceOrdering';

interface AppProps {
  onNavigate?: (path: '/' | '/cafe' | '/mexican') => void;
}

export default function App({ onNavigate }: AppProps) {
  const [apiKey, setApiKey] = useState(() => {
    try {
      return localStorage.getItem('typesafe_api_key') ?? '';
    } catch {
      return '';
    }
  });
  const [geminiKey, setGeminiKey] = useState(() => {
    try {
      return localStorage.getItem('gemini_api_key') ?? '';
    } catch {
      return '';
    }
  });
  const [sttModel, setSttModel] = useState<GeminiLiveModel>(() => {
    try {
      return (
        (localStorage.getItem('gemini_live_model') as GeminiLiveModel) ||
        'gemini-2.5-flash-native-audio-preview-12-2025'
      );
    } catch {
      return 'gemini-2.5-flash-native-audio-preview-12-2025';
    }
  });
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [reviewBurgerId, setReviewBurgerId] = useState<BurgerMenuId | null>(null);
  const [tickerIdx, setTickerIdx] = useState(0);

  const liveRaveFeed = BURGER_MENU_LIST.flatMap((b) =>
    BURGER_BUZZ[b.id].reviews.map((r) => ({
      burgerId: b.id,
      burgerName: b.name,
      ...r,
    })),
  );

  useEffect(() => {
    const id = window.setInterval(() => {
      setTickerIdx((i) => (i + 1) % liveRaveFeed.length);
    }, 4200);
    return () => window.clearInterval(id);
  }, [liveRaveFeed.length]);

  const handleSaveApiKey = (next: string) => {
    setApiKey(next);
    try {
      if (next) localStorage.setItem('typesafe_api_key', next);
      else localStorage.removeItem('typesafe_api_key');
    } catch {
      // Ignore storage errors
    }
  };

  const handleSaveGeminiKey = (next: string) => {
    setGeminiKey(next);
    try {
      if (next) localStorage.setItem('gemini_api_key', next);
      else localStorage.removeItem('gemini_api_key');
    } catch {
      // Ignore storage errors
    }
  };

  const handleChangeSttModel = (next: GeminiLiveModel) => {
    setSttModel(next);
    try {
      localStorage.setItem('gemini_live_model', next);
    } catch {
      // Ignore storage errors
    }
  };

  const voice = useVoiceOrdering(apiKey, geminiKey, sttModel, () => setSettingsOpen(true));

  const burgersTotal = voice.order.reduce(
    (sum, item) => sum + getItemPrice(item) * (item.quantity || 1),
    0,
  );
  const sidesTotal = voice.sides.reduce(
    (sum, s) => sum + SIDES_MENU[s.id].price * s.quantity,
    0,
  );
  const orderTotal = burgersTotal + sidesTotal;
  const hasAnyItems = voice.order.length > 0 || voice.sides.length > 0;

  return (
    <div className="flex min-h-screen flex-col bg-[#161311] text-[#f6f0e6]">
      {/* Centralized screen-reader live region for order updates */}
      <div aria-live="polite" aria-atomic="true" className="visually-hidden">
        {voice.announcement}
      </div>

      {/* Minimal Kiosk Header */}
      <header className="flex flex-wrap items-center justify-between gap-3 px-6 pt-5 pb-2 sm:px-8">
        <div className="flex items-center gap-3">
          <span className="font-display text-lg font-semibold tracking-tight text-[#f6f0e6]">
            Jevtore
          </span>
          {onNavigate && (
            <nav
              aria-label="Kiosk demos"
              className="flex items-center rounded-full border border-white/10 bg-white/[0.03] p-0.5 text-[11px]"
            >
              <span className="rounded-full bg-[#e5a438]/20 px-2.5 py-0.5 font-medium text-[#e5a438]">
                Burgers
              </span>
              <button
                type="button"
                onClick={() => onNavigate('/cafe')}
                className="cursor-pointer rounded-full px-2.5 py-0.5 text-[#f6f0e6]/55 transition-colors hover:text-[#f6f0e6]"
              >
                Café
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/mexican')}
                className="cursor-pointer rounded-full px-2.5 py-0.5 text-[#f6f0e6]/55 transition-colors hover:text-[#f6f0e6]"
              >
                Cantina
              </button>
            </nav>
          )}
        </div>

        {/* Right utility pills */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Audio / TTS toggle */}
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

          {/* Multilingual Voice Simulator Strip (EN / IT / SA / KO) */}
          <div
            className="flex items-center rounded-full border border-white/10 bg-white/[0.03] p-0.5"
            role="group"
            aria-label="Simulate voice order in different languages"
          >
            {DEMO_LANGUAGE_ORDER.map((lang) => {
              const meta = MULTILINGUAL_DEMOS[lang];
              const isPlayingThis = voice.isSimulating && voice.activeDemoLang === lang;
              return (
                <button
                  key={lang}
                  type="button"
                  onClick={() => {
                    if (isPlayingThis) {
                      voice.stopDemoScript();
                    } else {
                      void voice.playDemoScript(lang);
                    }
                  }}
                  aria-label={`${isPlayingThis ? 'Stop' : 'Simulate'} ${meta.label} voice order`}
                  className={`flex h-7 cursor-pointer items-center gap-1 rounded-full px-2.5 text-[11.5px] font-medium transition-colors ${
                    isPlayingThis
                      ? 'bg-[#e5a438]/20 text-[#e5a438]'
                      : 'text-[#f6f0e6]/70 hover:bg-white/[0.06] hover:text-[#f6f0e6]'
                  }`}
                >
                  {isPlayingThis ? (
                    <Square className="h-2.5 w-2.5 fill-current" aria-hidden="true" />
                  ) : (
                    <Play className="h-2.5 w-2.5 fill-current opacity-60" aria-hidden="true" />
                  )}
                  <span aria-hidden="true">{meta.flag}</span>
                  <span>{meta.label}</span>
                </button>
              );
            })}
          </div>

          {/* Jev Engine / Settings button */}
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="flex h-8 cursor-pointer items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3.5 text-xs font-medium text-[#f6f0e6]/80 transition-colors hover:border-white/20 hover:bg-white/[0.08]"
          >
            <span
              aria-hidden="true"
              className={`h-1.5 w-1.5 rounded-full ${
                voice.mode === 'jev' ? 'bg-[#4ade80]' : 'bg-[#e5a438]'
              }`}
            />
            <span>{voice.mode === 'jev' ? 'Jev Live' : 'Local Demo'}</span>
            <SlidersHorizontal className="h-3 w-3 text-[#f6f0e6]/45" aria-hidden="true" />
          </button>

          {hasAnyItems && (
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

      {/* Main Kiosk Stage */}
      <main className="flex flex-1 flex-col items-center justify-center px-6 py-6">
        {voice.orderFinished ? (
          /* Order Confirmed Receipt View */
          <section
            aria-label="Order confirmed"
            className="burger-card w-full max-w-lg rounded-3xl border border-[#4ade80]/25 bg-[#1d1916] p-7 shadow-[0_24px_70px_rgba(0,0,0,0.55)]"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#4ade80]/15 text-[#4ade80]">
                <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
              </div>
              <div>
                <h1 className="font-display text-2xl font-semibold text-[#f6f0e6]">
                  Order #{voice.orderNumber} Confirmed
                </h1>
                <p className="text-xs text-[#f6f0e6]/55">
                  Sending straight to the kitchen · Ready in ~6 mins
                </p>
              </div>
            </div>

            <div className="my-5 space-y-3 border-y border-white/10 py-4">
              {voice.order.map((item) => {
                const menu = BURGER_MENU[item.menuId];
                const qty = item.quantity || 1;
                return (
                  <div key={item.id} className="flex items-start justify-between gap-3">
                    <div>
                      <div className="text-sm font-semibold text-[#f6f0e6]">
                        {qty > 1 ? `${qty}× ` : ''}
                        {menu.name}
                      </div>
                      <div className="mt-0.5 text-xs text-[#f6f0e6]/55">
                        {PATTY_LABELS[item.patties]} · {CHEESE_LABELS[item.cheese]} ·{' '}
                        {HEAT_LABELS[item.heat]} · {BUN_LABELS[item.bun]}
                      </div>
                      <div className="mt-0.5 text-[11px] text-[#f6f0e6]/40">
                        {item.toppings.length > 0
                          ? item.toppings.map((t) => TOPPING_LABELS[t]).join(', ')
                          : 'Plain (no toppings)'}
                      </div>
                    </div>
                    <span className="font-mono-tech text-xs text-[#f6f0e6]/80">
                      ${(getItemPrice(item) * qty).toFixed(2)}
                    </span>
                  </div>
                );
              })}

              {voice.sides.map((s) => {
                const side = SIDES_MENU[s.id];
                return (
                  <div key={s.id} className="flex items-center justify-between gap-3">
                    <div className="text-sm text-[#f6f0e6]/90">
                      {s.quantity}× {side.name}
                    </div>
                    <span className="font-mono-tech text-xs text-[#f6f0e6]/80">
                      ${(side.price * s.quantity).toFixed(2)}
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="mb-6 flex items-baseline justify-between">
              <span className="text-sm font-medium text-[#f6f0e6]/65">Total</span>
              <span className="font-mono-tech text-xl font-semibold text-[#e5a438]">
                ${orderTotal.toFixed(2)}
              </span>
            </div>

            <button
              type="button"
              onClick={voice.clearOrder}
              className="w-full cursor-pointer rounded-full bg-[#f6f0e6] py-3 text-sm font-semibold text-[#161311] transition-opacity hover:opacity-90"
            >
              Start New Order
            </button>
          </section>
        ) : !hasAnyItems ? (
          <section className="flex max-w-3xl flex-col items-center text-center">
            <h1 className="font-display text-3xl font-semibold tracking-[-0.02em] text-[#f6f0e6] sm:text-5xl">
              What can I get started for you?
            </h1>
            <p className="mt-3 max-w-xl text-sm text-[#f6f0e6]/55 sm:text-[15px]">
              Order burgers, sides &amp; drinks in English, Italian, Saudi Arabic, or Korean—say{' '}
              <span className="text-[#f6f0e6]/85">“I&apos;m done”</span> whenever you&apos;re ready to place your order.
            </p>

            {/* 4 Demo Burgers Menu Strip with Live Reviews & Social Proof */}
            <div className="mt-7 grid w-full grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {BURGER_MENU_LIST.map((burger) => {
                const buzz = BURGER_BUZZ[burger.id];
                return (
                  <div
                    key={burger.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => voice.addMenuBurger(burger.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        voice.addMenuBurger(burger.id);
                      }
                    }}
                    className="group relative flex h-full cursor-pointer flex-col items-center rounded-2xl border border-white/[0.08] bg-white/[0.025] p-3.5 text-center transition-all hover:border-[#e5a438]/45 hover:bg-white/[0.05]"
                  >
                    {/* Top Hype Badge + Live Star Pill (flex row, never overlaps) */}
                    <div className="mb-2 flex w-full items-center justify-between gap-1.5">
                      <span className="inline-flex min-w-0 items-center gap-1 rounded-full border border-[#e5a438]/30 bg-[#e5a438]/12 px-2 py-0.5 text-[10px] font-semibold text-[#e5a438]">
                        <Sparkles className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                        <span className="truncate">{buzz.hypeBadge}</span>
                      </span>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setReviewBurgerId(burger.id);
                        }}
                        aria-label={`Read ${buzz.reviewCount} reviews for ${burger.name}`}
                        className="inline-flex shrink-0 cursor-pointer items-center gap-0.5 rounded-full border border-white/12 bg-black/40 px-2 py-0.5 text-[10.5px] font-semibold text-[#f6f0e6] transition-colors hover:border-[#e5a438]/60 hover:text-[#e5a438]"
                      >
                        <Star className="h-2.5 w-2.5 fill-[#e5a438] text-[#e5a438]" aria-hidden="true" />
                        <span>{buzz.rating.toFixed(1)}</span>
                      </button>
                    </div>

                    <div className="mb-1.5 h-24 w-24 sm:h-28 sm:w-28">
                      <img
                        src={burger.image}
                        alt={burger.name}
                        className="burger-photo-blend h-full w-full object-contain transition-transform duration-300 group-hover:scale-105"
                        draggable={false}
                      />
                    </div>

                    <div className="flex flex-wrap items-baseline justify-center gap-x-1.5 gap-y-0.5">
                      <span className="text-[14px] font-semibold text-[#f6f0e6]">
                        {burger.name}
                      </span>
                      <span className="font-mono-tech text-[11px] text-[#e5a438]/85">
                        ${burger.price.toFixed(2)}
                      </span>
                    </div>

                    {/* Mouth-watering Customer Quote */}
                    <p className="mt-1.5 mb-3 line-clamp-2 text-[11px] italic leading-snug text-[#f6f0e6]/72">
                      “{buzz.headlineQuote}”
                    </p>

                    {/* Footer pinned to bottom: Ordered Today + Read Raves CTA */}
                    <div className="mt-auto flex w-full items-center justify-between gap-2 border-t border-white/[0.07] pt-2.5 text-[10.5px]">
                      <span className="inline-flex items-center gap-1 text-[#f6f0e6]/50">
                        <Flame className="h-3 w-3 text-[#e5a438]" aria-hidden="true" />
                        {buzz.orderedToday} today
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setReviewBurgerId(burger.id);
                        }}
                        className="inline-flex cursor-pointer items-center gap-1 font-semibold text-[#e5a438]/90 hover:text-[#e5a438]"
                      >
                        <MessageSquareQuote className="h-3 w-3" aria-hidden="true" />
                        Read raves
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* 3 Sides Strip with Star Ratings & Craving Tooltips */}
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              <span className="text-xs text-[#f6f0e6]/40">Sides:</span>
              {SIDES_LIST.map((side) => {
                const sb = SIDE_BUZZ[side.id];
                return (
                  <button
                    key={side.id}
                    type="button"
                    title={`${sb.tag} — "${sb.quote}"`}
                    onClick={() => voice.addSide(side.id)}
                    className="flex cursor-pointer items-center gap-2 rounded-full border border-white/10 bg-white/[0.025] py-1 pr-3 pl-1.5 text-xs text-[#f6f0e6]/85 transition-colors hover:border-[#e5a438]/45 hover:text-[#f6f0e6]"
                  >
                    <img
                      src={side.image}
                      alt={side.name}
                      className="h-6 w-6 rounded-full object-cover"
                      draggable={false}
                    />
                    <span>{side.name}</span>
                    <span className="inline-flex items-center gap-0.5 text-[10.5px] font-medium text-[#e5a438]">
                      <Star className="h-2.5 w-2.5 fill-[#e5a438]" aria-hidden="true" />
                      {sb.rating.toFixed(1)}
                    </span>
                    <span className="font-mono-tech text-[10.5px] text-[#f6f0e6]/45">
                      ${side.price.toFixed(2)}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* 4 Drinks Strip with Star Ratings & Craving Tooltips */}
            <div className="mt-2.5 flex flex-wrap items-center justify-center gap-2.5">
              <span className="text-xs text-[#f6f0e6]/40">Drinks:</span>
              {DRINKS_LIST.map((drink) => {
                const db = SIDE_BUZZ[drink.id];
                return (
                  <button
                    key={drink.id}
                    type="button"
                    title={`${db.tag} — "${db.quote}"`}
                    onClick={() => voice.addSide(drink.id)}
                    className="flex cursor-pointer items-center gap-2 rounded-full border border-white/10 bg-white/[0.025] py-1 pr-3 pl-1.5 text-xs text-[#f6f0e6]/85 transition-colors hover:border-[#e5a438]/45 hover:text-[#f6f0e6]"
                  >
                    <img
                      src={drink.image}
                      alt={drink.name}
                      className="h-6 w-6 rounded-full object-cover"
                      draggable={false}
                    />
                    <span>{drink.name}</span>
                    <span className="inline-flex items-center gap-0.5 text-[10.5px] font-medium text-[#e5a438]">
                      <Star className="h-2.5 w-2.5 fill-[#e5a438]" aria-hidden="true" />
                      {db.rating.toFixed(1)}
                    </span>
                    <span className="font-mono-tech text-[10.5px] text-[#f6f0e6]/45">
                      ${drink.price.toFixed(2)}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Live Rotating Customer Buzz Ticker */}
            {liveRaveFeed[tickerIdx] && (
              <button
                type="button"
                onClick={() => setReviewBurgerId(liveRaveFeed[tickerIdx].burgerId)}
                className="mt-5 inline-flex max-w-2xl cursor-pointer items-center gap-2 rounded-full border border-[#e5a438]/25 bg-[#1d1814]/90 px-4 py-1.5 text-xs text-[#f6f0e6]/85 transition-colors hover:border-[#e5a438]/55"
              >
                <span className="inline-flex shrink-0 items-center gap-1 font-semibold text-[#e5a438]">
                  <Star className="h-3 w-3 fill-[#e5a438]" aria-hidden="true" />
                  4.9/5
                </span>
                <span className="truncate italic text-[#f6f0e6]/90">
                  “{liveRaveFeed[tickerIdx].quote}”
                </span>
                <span className="hidden shrink-0 text-[11px] text-[#f6f0e6]/45 sm:inline">
                  — {liveRaveFeed[tickerIdx].author} on{' '}
                  <strong className="font-medium text-[#e5a438]/90">
                    {liveRaveFeed[tickerIdx].burgerName}
                  </strong>
                </span>
              </button>
            )}
          </section>
        ) : (
          <section
            aria-label="Current order"
            className="flex w-full max-w-[1260px] flex-col items-center"
          >
            <h1 className="visually-hidden">Your Order</h1>

            {/* Horizontal row of active burgers + side cards */}
            <div className="flex w-full flex-wrap items-start justify-center gap-x-6 gap-y-10 sm:gap-x-9">
              {voice.order.map((item, idx) => (
                <BurgerCard
                  key={item.id}
                  item={item}
                  index={idx}
                  isFocused={item.id === voice.lastFocusedId}
                  onUpdate={voice.updateOrderItem}
                  onToggleTopping={voice.toggleTopping}
                  onRemove={voice.removeOrderItem}
                  onIncrement={voice.incrementBurger}
                  onDecrement={voice.decrementBurger}
                  onInspectReviews={setReviewBurgerId}
                />
              ))}

              {/* Active Sides Cards */}
              {voice.sides.map((s) => {
                const side = SIDES_MENU[s.id];
                const flashed = Boolean(s.justUpdated);
                return (
                  <article
                    key={s.id}
                    aria-label={`${side.name}, quantity ${s.quantity}`}
                    className="burger-card group relative flex w-[184px] shrink-0 flex-col items-center select-none"
                  >
                    <button
                      type="button"
                      onClick={() => voice.removeSideItem(s.id)}
                      aria-label={`Remove ${side.name}`}
                      className="absolute top-1 right-1 z-10 flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border border-white/10 bg-[#231d19]/90 text-[#f6f0e6]/60 opacity-0 transition-opacity hover:border-white/25 hover:text-[#f6f0e6] focus-visible:opacity-100 group-hover:opacity-100"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>

                    <div className="relative mb-2 flex h-[156px] w-[156px] items-center justify-center sm:h-[168px] sm:w-[168px]">
                      <img
                        src={side.image}
                        alt={side.name}
                        className="burger-photo-blend h-full w-full object-contain"
                        draggable={false}
                      />
                    </div>

                    <div className="mb-2.5 flex items-baseline gap-2">
                      <h2
                        className={`text-[16px] font-semibold transition-colors ${
                          flashed ? 'text-[#e5a438]' : 'text-[#f6f0e6]'
                        }`}
                      >
                        {side.name}
                      </h2>
                      <span className="font-mono-tech text-[11px] text-[#f6f0e6]/42">
                        ${(side.price * s.quantity).toFixed(2)}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.03] px-2 py-1">
                      <button
                        type="button"
                        onClick={() => voice.decrementSide(s.id)}
                        aria-label={`Decrease ${side.name} quantity`}
                        className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-full text-[#f6f0e6]/70 hover:bg-white/10 hover:text-[#f6f0e6]"
                      >
                        <Minus className="h-3 w-3" aria-hidden="true" />
                      </button>
                      <span className="font-mono-tech min-w-[20px] text-center text-xs font-medium text-[#f6f0e6]">
                        {s.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => voice.addSide(s.id)}
                        aria-label={`Increase ${side.name} quantity`}
                        className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-full text-[#f6f0e6]/70 hover:bg-white/10 hover:text-[#f6f0e6]"
                      >
                        <Plus className="h-3 w-3" aria-hidden="true" />
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>

            {/* Quick-add Burgers + Sides + Finish Order */}
            <div className="mt-9 flex flex-wrap items-center justify-center gap-2 text-xs text-[#f6f0e6]/50">
              <span className="text-[#f6f0e6]/35">Add:</span>
              {BURGER_MENU_LIST.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => voice.addMenuBurger(b.id)}
                  className="cursor-pointer rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1 text-[11.5px] text-[#f6f0e6]/70 transition-colors hover:border-[#e5a438]/40 hover:text-[#f6f0e6]"
                >
                  + {b.shortName}
                </button>
              ))}
              <span className="mx-1 h-3 w-px bg-white/12" aria-hidden="true" />
              {SIDES_LIST.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => voice.addSide(s.id)}
                  className="cursor-pointer rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1 text-[11.5px] text-[#f6f0e6]/70 transition-colors hover:border-[#e5a438]/40 hover:text-[#f6f0e6]"
                >
                  + {s.shortName}
                </button>
              ))}
              <span className="mx-1 h-3 w-px bg-white/12" aria-hidden="true" />
              {DRINKS_LIST.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => voice.addSide(d.id)}
                  className="cursor-pointer rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1 text-[11.5px] text-[#f6f0e6]/70 transition-colors hover:border-[#e5a438]/40 hover:text-[#f6f0e6]"
                >
                  + {d.shortName}
                </button>
              ))}
              <span className="mx-1 h-3 w-px bg-white/12" aria-hidden="true" />
              <button
                type="button"
                onClick={voice.finishOrder}
                className="flex cursor-pointer items-center gap-1.5 rounded-full bg-[#e5a438] px-4 py-1.5 text-xs font-semibold text-[#161311] transition-opacity hover:opacity-90"
              >
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                I&apos;m Done · ${orderTotal.toFixed(2)}
              </button>
            </div>
          </section>
        )}
      </main>

      {/* Bottom Floating Voice Bar (always visible above Customer Raves modal) */}
      <footer className="sticky bottom-0 z-50 pb-7 pt-2">
        <VoiceBar
          committedText={voice.committedText}
          interimText={voice.interimText}
          isListening={voice.isListening}
          connectionState={voice.connectionState}
          isSimulating={voice.isSimulating}
          isEvaluating={voice.isEvaluating}
          latencyMs={voice.latencyMs}
          micLevel={voice.micLevel}
          sttModel={sttModel}
          voiceError={voice.voiceError}
          activeDemoLang={voice.activeDemoLang}
          activeGloss={voice.activeGloss}
          onToggleListening={voice.toggleListening}
          onManualSubmit={voice.submitManualPhrase}
        />
      </footer>

      {/* Brought-Forward Customer Raves Spotlight Modal */}
      <ReviewSpotlightModal
        burgerId={reviewBurgerId}
        onClose={() => setReviewBurgerId(null)}
        onAddBurger={voice.addMenuBurger}
      />

      {/* Jev + Gemini Settings Modal */}
      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        apiKey={apiKey}
        onSaveApiKey={handleSaveApiKey}
        geminiKey={geminiKey}
        onSaveGeminiKey={handleSaveGeminiKey}
        sttModel={sttModel}
        onChangeSttModel={handleChangeSttModel}
        mode={voice.mode}
        model={voice.model}
        hasEnvKey={voice.hasEnvKey}
        hasEnvGeminiKey={voice.hasEnvGeminiKey}
        previewingLang={voice.previewingLang}
        selectedVoices={voice.selectedVoices}
        onSelectVoice={voice.setVoiceForLang}
        onPreviewVoice={voice.previewVoice}
        lastTrace={voice.lastTrace}
        totalCalls={voice.totalCalls}
        totalCostUsd={voice.totalCostUsd}
      />
    </div>
  );
}
