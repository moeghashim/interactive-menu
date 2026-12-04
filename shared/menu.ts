export type BurgerMenuId =
  | 'classic_smash'
  | 'truffle_swiss'
  | 'nashville_chicken'
  | 'smoky_bbq';

export type PattyCount = 'single' | 'double' | 'triple';
export type CheeseOption = 'american' | 'swiss' | 'cheddar' | 'none';
export type HeatLevel = 'mild' | 'medium' | 'spicy';
export type BunStyle = 'brioche' | 'lettuce_wrap' | 'gluten_free';

export type ToppingId =
  | 'pickles'
  | 'lettuce'
  | 'tomato'
  | 'onions'
  | 'bacon'
  | 'mushrooms'
  | 'jalapenos'
  | 'sauce';

export type SideId =
  | 'fries'
  | 'mashed_potato'
  | 'apple_pie'
  | 'cola'
  | 'sprite'
  | 'sparkling_water'
  | 'milkshake';

export type DemoLanguage = 'en-US' | 'en-EG' | 'en-IN' | 'it-IT' | 'ar-SA' | 'ko-KR';

export interface SideMenuItem {
  id: SideId;
  category: 'side' | 'drink';
  name: string;
  shortName: string;
  price: number;
  image: string;
}

export interface SideOrderItem {
  id: SideId;
  quantity: number;
  justUpdated?: number;
}

export interface GeminiVoiceOption {
  id: string;
  name: string;
  style: string;
}

export const GEMINI_TTS_VOICES: GeminiVoiceOption[] = [
  { id: 'Kore', name: 'Kore', style: 'Firm & warm' },
  { id: 'Puck', name: 'Puck', style: 'Upbeat & friendly' },
  { id: 'Aoede', name: 'Aoede', style: 'Breezy & natural' },
  { id: 'Charon', name: 'Charon', style: 'Calm & steady' },
  { id: 'Fenrir', name: 'Fenrir', style: 'Energetic & lively' },
  { id: 'Zephyr', name: 'Zephyr', style: 'Bright & clear' },
  { id: 'Leda', name: 'Leda', style: 'Youthful & expressive' },
  { id: 'Orus', name: 'Orus', style: 'Deep & grounded' },
  { id: 'Sulafat', name: 'Sulafat', style: 'Warm & conversational' },
  { id: 'Achird', name: 'Achird', style: 'Friendly & casual' },
];

export const DEFAULT_GEMINI_VOICES: Record<DemoLanguage, string> = {
  'en-US': 'Puck',
  'en-EG': 'Fenrir',
  'en-IN': 'Zephyr',
  'it-IT': 'Aoede',
  'ar-SA': 'Orus',
  'ko-KR': 'Kore',
};

export const SIDES_MENU: Record<SideId, SideMenuItem> = {
  fries: {
    id: 'fries',
    category: 'side',
    name: 'Crispy Fries',
    shortName: 'Fries',
    price: 4.5,
    image: '/sides/fries.jpg',
  },
  mashed_potato: {
    id: 'mashed_potato',
    category: 'side',
    name: 'Mashed Potato',
    shortName: 'Mashed Potato',
    price: 5.0,
    image: '/sides/mashed-potato.jpg',
  },
  apple_pie: {
    id: 'apple_pie',
    category: 'side',
    name: 'Apple Pie',
    shortName: 'Apple Pie',
    price: 4.5,
    image: '/sides/apple-pie.jpg',
  },
  cola: {
    id: 'cola',
    category: 'drink',
    name: 'Cola',
    shortName: 'Cola',
    price: 3.0,
    image: '/drinks/cola.jpg',
  },
  sprite: {
    id: 'sprite',
    category: 'drink',
    name: 'Sprite',
    shortName: 'Sprite',
    price: 3.0,
    image: '/drinks/sprite.jpg',
  },
  sparkling_water: {
    id: 'sparkling_water',
    category: 'drink',
    name: 'Sparkling Water',
    shortName: 'Sparkling',
    price: 3.0,
    image: '/drinks/sparkling-water.jpg',
  },
  milkshake: {
    id: 'milkshake',
    category: 'drink',
    name: 'Milkshake',
    shortName: 'Milkshake',
    price: 6.0,
    image: '/drinks/milkshake.jpg',
  },
};

export const SIDES_LIST: SideMenuItem[] = [
  SIDES_MENU.fries,
  SIDES_MENU.mashed_potato,
  SIDES_MENU.apple_pie,
];

export const DRINKS_LIST: SideMenuItem[] = [
  SIDES_MENU.cola,
  SIDES_MENU.sprite,
  SIDES_MENU.sparkling_water,
  SIDES_MENU.milkshake,
];

export interface BurgerMenuItem {
  id: BurgerMenuId;
  name: string;
  shortName: string;
  tagline: string;
  price: number;
  image: string;
  pattyKind: 'beef' | 'chicken';
  sauceStyle: 'house' | 'truffle' | 'comeback' | 'bbq';
  defaults: {
    patties: PattyCount;
    cheese: CheeseOption;
    heat: HeatLevel;
    bun: BunStyle;
    toppings: ToppingId[];
  };
}

export interface OrderItem {
  id: string;
  menuId: BurgerMenuId;
  quantity: number;
  patties: PattyCount;
  cheese: CheeseOption;
  heat: HeatLevel;
  bun: BunStyle;
  toppings: ToppingId[];
  /** Which fields/toppings just changed on the latest voice tick (for warm amber highlight) */
  justUpdated?: Partial<
    Record<'patties' | 'cheese' | 'heat' | 'bun' | 'added' | `topping:${ToppingId}`, number>
  >;
}

export function isSameBurgerConfig(
  a: Pick<OrderItem, 'menuId' | 'patties' | 'cheese' | 'heat' | 'bun' | 'toppings'>,
  b: Pick<OrderItem, 'menuId' | 'patties' | 'cheese' | 'heat' | 'bun' | 'toppings'>,
): boolean {
  if (
    a.menuId !== b.menuId ||
    a.patties !== b.patties ||
    a.cheese !== b.cheese ||
    a.heat !== b.heat ||
    a.bun !== b.bun ||
    a.toppings.length !== b.toppings.length
  ) {
    return false;
  }
  const sa = [...a.toppings].sort();
  const sb = [...b.toppings].sort();
  return sa.every((t, i) => t === sb[i]);
}

export interface JevDecisionTrace {
  action: string;
  actionConfidence: number;
  isActionableProb: number;
  menuItem?: string;
  menuConfidence?: number;
  targetSlot?: string;
  changes: Array<{ field: string; value: string; confidence: number }>;
}

export interface DecideRequest {
  transcript: string;
  delta: string;
  order: OrderItem[];
  sides: SideOrderItem[];
  lastFocusedId?: string | null;
}

export interface DecideResponse {
  order: OrderItem[];
  sides: SideOrderItem[];
  orderFinished: boolean;
  lastFocusedId: string | null;
  changed: boolean;
  consumedLength: number;
  latencyMs: number;
  mode: 'jev' | 'local';
  model: string;
  estimatedCostUsd: number;
  trace: JevDecisionTrace;
  summary?: string;
}

export const ALL_TOPPINGS: ToppingId[] = [
  'pickles',
  'lettuce',
  'tomato',
  'onions',
  'bacon',
  'mushrooms',
  'jalapenos',
  'sauce',
];

export const TOPPING_LABELS: Record<ToppingId, string> = {
  pickles: 'Pickles',
  lettuce: 'Lettuce',
  tomato: 'Tomato',
  onions: 'Onions',
  bacon: 'Bacon',
  mushrooms: 'Mushrooms',
  jalapenos: 'Jalapeños',
  sauce: 'Sauce',
};

export const BURGER_MENU: Record<BurgerMenuId, BurgerMenuItem> = {
  classic_smash: {
    id: 'classic_smash',
    name: 'Classic Smash',
    shortName: 'Smash',
    tagline: 'Lacy seared beef, American cheese, pickles, lettuce & house sauce',
    price: 11.5,
    image: '/burgers/classic-smash.jpg',
    pattyKind: 'beef',
    sauceStyle: 'house',
    defaults: {
      patties: 'double',
      cheese: 'american',
      heat: 'mild',
      bun: 'brioche',
      toppings: ['pickles', 'lettuce', 'tomato', 'onions', 'sauce'],
    },
  },
  truffle_swiss: {
    id: 'truffle_swiss',
    name: 'Truffle Swiss',
    shortName: 'Truffle',
    tagline: 'Seared beef, melted Swiss, cremini mushrooms, onions & truffle aioli',
    price: 13.5,
    image: '/burgers/truffle-swiss.jpg',
    pattyKind: 'beef',
    sauceStyle: 'truffle',
    defaults: {
      patties: 'single',
      cheese: 'swiss',
      heat: 'mild',
      bun: 'brioche',
      toppings: ['mushrooms', 'onions', 'sauce'],
    },
  },
  nashville_chicken: {
    id: 'nashville_chicken',
    name: 'Nashville Crispy',
    shortName: 'Nashville',
    tagline: 'Spiced buttermilk chicken, pickles, crisp lettuce & comeback sauce',
    price: 12.5,
    image: '/burgers/nashville-chicken.jpg',
    pattyKind: 'chicken',
    sauceStyle: 'comeback',
    defaults: {
      patties: 'single',
      cheese: 'none',
      heat: 'spicy',
      bun: 'brioche',
      toppings: ['pickles', 'lettuce', 'sauce'],
    },
  },
  smoky_bbq: {
    id: 'smoky_bbq',
    name: 'Smoky BBQ Bacon',
    shortName: 'BBQ Bacon',
    tagline: 'Chargrilled beef, sharp cheddar, smoked bacon, onions & BBQ glaze',
    price: 14.0,
    image: '/burgers/smoky-bbq.jpg',
    pattyKind: 'beef',
    sauceStyle: 'bbq',
    defaults: {
      patties: 'single',
      cheese: 'cheddar',
      heat: 'medium',
      bun: 'brioche',
      toppings: ['bacon', 'onions', 'pickles', 'sauce'],
    },
  },
};

export const BURGER_MENU_LIST: BurgerMenuItem[] = [
  BURGER_MENU.classic_smash,
  BURGER_MENU.truffle_swiss,
  BURGER_MENU.nashville_chicken,
  BURGER_MENU.smoky_bbq,
];

export const PATTY_LABELS: Record<PattyCount, string> = {
  single: 'Single',
  double: 'Double',
  triple: 'Triple',
};

export const CHEESE_LABELS: Record<CheeseOption, string> = {
  american: 'American',
  swiss: 'Swiss',
  cheddar: 'Cheddar',
  none: 'No cheese',
};

export const HEAT_LABELS: Record<HeatLevel, string> = {
  mild: 'Mild',
  medium: 'Medium',
  spicy: 'Spicy',
};

export const BUN_LABELS: Record<BunStyle, string> = {
  brioche: 'Brioche',
  lettuce_wrap: 'Lettuce wrap',
  gluten_free: 'Gluten-free',
};

export interface DemoClause {
  text: string;
  gloss?: string;
}

export interface DemoScript {
  lang: DemoLanguage;
  label: string;
  nativeLabel: string;
  flag: string;
  rtl?: boolean;
  /** Optional speaking style instruction for Gemini Native TTS */
  ttsStyle?: string;
  clauses: DemoClause[];
}

export const MULTILINGUAL_DEMOS: Record<DemoLanguage, DemoScript> = {
  'en-US': {
    lang: 'en-US',
    label: 'English',
    nativeLabel: 'English',
    flag: '🇺🇸',
    clauses: [
      { text: 'Can I get a Classic Smash' },
      { text: 'actually make it a triple with cheddar, no pickles, add bacon' },
      { text: 'and add fries and an apple pie' },
      { text: "That's all, I'm done!" },
    ],
  },
  'en-EG': {
    lang: 'en-EG',
    label: 'Egyptian EN',
    nativeLabel: 'Egyptian English',
    flag: '🇪🇬',
    ttsStyle:
      'Speak in English with a warm, authentic Egyptian accent (Cairo style), casual and friendly like an Egyptian customer who speaks English as a second language with natural Egyptian cadence and pronunciation',
    clauses: [
      {
        text: 'Hello my friend, give me one Classic Smash please',
        gloss: 'Natural Egyptian-accented English · non-fluent phrasing',
      },
      {
        text: 'make it triple, put cheddar, no pickles, and put bacon also',
        gloss: 'Casual grammar ("put cheddar… put bacon also")',
      },
      {
        text: 'and give me fries and one cola',
        gloss: 'Adding Crispy Fries + Cola',
      },
      {
        text: "Okay habibi, that's it, I finish!",
        gloss: 'Non-fluent finish ("I finish!") → Order Confirmed',
      },
    ],
  },
  'en-IN': {
    lang: 'en-IN',
    label: 'Indian EN',
    nativeLabel: 'Indian English',
    flag: '🇮🇳',
    ttsStyle:
      'Speak in warm, authentic Indian-accented English with natural Indian rhythm, friendly politeness, and expressive intonation like a customer ordering at a burger counter',
    clauses: [
      {
        text: 'Hello, please give me one Nashville Crispy',
        gloss: 'Indian-accented English · Nashville Crispy Chicken',
      },
      {
        text: 'make it spicy only, put lettuce wrap, and add jalapeños',
        gloss: 'Natural Indian English phrasing ("spicy only, put lettuce wrap")',
      },
      {
        text: 'also give me one mashed potato and one milkshake',
        gloss: 'Adding Mashed Potato + Milkshake',
      },
      {
        text: "Okay, that's all, I am done!",
        gloss: 'Order Confirmed',
      },
    ],
  },
  'it-IT': {
    lang: 'it-IT',
    label: 'Italian EN',
    nativeLabel: 'Italiano + EN',
    flag: '🇮🇹',
    ttsStyle:
      'Speak with a warm, expressive Italian accent, naturally mixing English and Italian words (code-switching) like an Italian tourist who knows some English and fills in the rest in Italian',
    clauses: [
      {
        text: 'Ciao, I want one Classic Smash per favore',
        gloss: 'Code-switching: Italian + English',
      },
      {
        text: 'make it triplo with cheddar, senza pickles and add pancetta',
        gloss: 'Mixed Italian/English modifiers ("triplo… senza pickles… pancetta")',
      },
      {
        text: 'and also patatine fries and one sparkling water',
        gloss: 'Adding Crispy Fries + Sparkling Water',
      },
      {
        text: "Basta così, grazie, I'm done!",
        gloss: 'Mixed Italian/English finish → Order Confirmed',
      },
    ],
  },
  'ar-SA': {
    lang: 'ar-SA',
    label: 'Saudi',
    nativeLabel: 'السعودية',
    flag: '🇸🇦',
    rtl: true,
    clauses: [
      {
        text: 'أبي كلاسيك سماش لو سمحت',
        gloss: 'I want a Classic Smash please',
      },
      {
        text: 'خله تريبل مع جبن شيدر وبدون مخلل وزد بيكون',
        gloss: 'make it triple with cheddar, no pickles and add bacon',
      },
      {
        text: 'وزد بطاطس مقلية وفطيرة تفاح',
        gloss: 'and add fries and an apple pie',
      },
      {
        text: 'خلاص، هذا كل شي!',
        gloss: "I'm done, that's everything!",
      },
    ],
  },
  'ko-KR': {
    lang: 'ko-KR',
    label: 'Korean',
    nativeLabel: '한국어',
    flag: '🇰🇷',
    clauses: [
      {
        text: '클래식 스매시 하나 주세요',
        gloss: 'One Classic Smash please',
      },
      {
        text: '트리플로 바꾸고 체다 치즈, 피클 빼고 베이컨 추가해 주세요',
        gloss: 'make it triple with cheddar, no pickles and add bacon',
      },
      {
        text: '감자튀김이랑 애플파이도 추가해 주세요',
        gloss: 'please also add fries and an apple pie',
      },
      {
        text: '다 됐어요, 주문할게요!',
        gloss: "I'm done, place the order!",
      },
    ],
  },
};

export const DEMO_LANGUAGE_ORDER: DemoLanguage[] = [
  'en-US',
  'en-EG',
  'en-IN',
  'it-IT',
  'ar-SA',
  'ko-KR',
];

export function getBurgerImage(item: Pick<OrderItem, 'menuId' | 'patties' | 'cheese' | 'bun' | 'toppings'>): string {
  if (item.menuId === 'classic_smash') {
    if (item.cheese === 'none') return '/burgers/classic-smash-no-cheese.jpg';
    if (
      item.patties === 'triple' ||
      (item.toppings.includes('bacon') && !item.toppings.includes('pickles')) ||
      item.cheese === 'cheddar'
    ) {
      return '/burgers/classic-smash-triple-bacon.jpg';
    }
    return '/burgers/classic-smash.jpg';
  }
  if (item.menuId === 'truffle_swiss') {
    if (item.cheese === 'none') return '/burgers/truffle-swiss-no-cheese.jpg';
    return '/burgers/truffle-swiss.jpg';
  }
  if (item.menuId === 'nashville_chicken') {
    if (item.bun === 'lettuce_wrap') return '/burgers/nashville-lettuce-wrap.jpg';
    return '/burgers/nashville-chicken.jpg';
  }
  return BURGER_MENU[item.menuId].image;
}

export function getItemPrice(item: OrderItem): number {
  const menu = BURGER_MENU[item.menuId];
  const base = menu.price;
  const pattyValue: Record<PattyCount, number> = { single: 1, double: 2, triple: 3 };
  const pattyDelta = (pattyValue[item.patties] - pattyValue[menu.defaults.patties]) * 2.5;
  const gfDelta = item.bun === 'gluten_free' ? 1.5 : 0;
  const extraBacon =
    item.toppings.includes('bacon') && !menu.defaults.toppings.includes('bacon') ? 1.75 : 0;
  const extraMushrooms =
    item.toppings.includes('mushrooms') && !menu.defaults.toppings.includes('mushrooms') ? 1.0 : 0;
  return Math.max(8, base + pattyDelta + gfDelta + extraBacon + extraMushrooms);
}

export interface CustomerReview {
  author: string;
  rating: number;
  timeAgo: string;
  verifiedCombo: string;
  quote: string;
}

export interface ItemBuzz {
  rating: number;
  reviewCount: number;
  wouldOrderAgainPct: number;
  orderedToday: number;
  hypeBadge: string;
  flavorTags: string[];
  headlineQuote: string;
  headlineAuthor: string;
  reviews: CustomerReview[];
}

export const BURGER_BUZZ: Record<BurgerMenuId, ItemBuzz> = {
  classic_smash: {
    rating: 4.9,
    reviewCount: 1428,
    wouldOrderAgainPct: 98,
    orderedToday: 94,
    hypeBadge: '#1 Fan Favorite',
    flavorTags: ['Lacy Crispy Edges', 'Melted Cheese Pull', 'House Sauce'],
    headlineQuote: 'Those lacy crispy edges ruined every other burger for me.',
    headlineAuthor: 'Maya K.',
    reviews: [
      {
        author: 'Maya K.',
        rating: 5,
        timeAgo: '14m ago',
        verifiedCombo: 'Double · American · Extra Pickles',
        quote: 'Those lacy crispy edges ruined every other burger for me. Juicy inside, crunch on every bite!',
      },
      {
        author: 'Devon R.',
        rating: 5,
        timeAgo: '1h ago',
        verifiedCombo: 'Triple · Cheddar · + Bacon',
        quote: 'Went triple with bacon and my jaw hit the floor. Zero dryness, pure seared beef heaven.',
      },
      {
        author: 'Layla S.',
        rating: 5,
        timeAgo: '3h ago',
        verifiedCombo: 'Double · Brioche · House Sauce',
        quote: 'The toasted brioche + house sauce combo is dangerously addictive. Already planning my next visit.',
      },
    ],
  },
  truffle_swiss: {
    rating: 4.9,
    reviewCount: 892,
    wouldOrderAgainPct: 97,
    orderedToday: 61,
    hypeBadge: "Chef's Obsession",
    flavorTags: ['Black Truffle Aioli', 'Seared Mushrooms', 'Velvety Swiss'],
    headlineQuote: 'Tastes like a $32 steakhouse burger in a toasted brioche.',
    headlineAuthor: 'Marco B.',
    reviews: [
      {
        author: 'Marco B.',
        rating: 5,
        timeAgo: '22m ago',
        verifiedCombo: 'Double · Swiss · Roasted Mushrooms',
        quote: 'Tastes like a $32 steakhouse burger in a toasted brioche. That black truffle aioli is liquid gold.',
      },
      {
        author: 'Priya N.',
        rating: 5,
        timeAgo: '2h ago',
        verifiedCombo: 'Single · Swiss · Extra Mushrooms',
        quote: 'Earthy, rich, and not overpowering—the caramelized onions + Swiss melt together like a dream.',
      },
      {
        author: 'Omar H.',
        rating: 5,
        timeAgo: '4h ago',
        verifiedCombo: 'Double · Medium Heat · Truffle',
        quote: 'Ordered this on a whim and now I can’t order anything else. Smells incredible the second it lands.',
      },
    ],
  },
  nashville_chicken: {
    rating: 4.8,
    reviewCount: 1164,
    wouldOrderAgainPct: 96,
    orderedToday: 78,
    hypeBadge: 'Viral Crunch',
    flavorTags: ['Shatteringly Crispy', 'Nashville Heat', 'Comeback Sauce'],
    headlineQuote: 'You can literally hear the crunch across the table!',
    headlineAuthor: 'Tariq A.',
    reviews: [
      {
        author: 'Tariq A.',
        rating: 5,
        timeAgo: '9m ago',
        verifiedCombo: 'Spicy · Brioche · Pickles',
        quote: 'You can literally hear the crunch across the table! Spicy kick + cool comeback sauce = perfection.',
      },
      {
        author: 'Chloe W.',
        rating: 5,
        timeAgo: '50m ago',
        verifiedCombo: 'Medium · Lettuce Wrap',
        quote: 'Even in a lettuce wrap the chicken stays insanely crispy from first bite to last.',
      },
      {
        author: 'Min-Jun P.',
        rating: 5,
        timeAgo: '2h ago',
        verifiedCombo: 'Spicy · + Jalapeños · + Cheese',
        quote: 'Bold spice that actually has flavor, not just heat. Pairs unreal with a cold milkshake.',
      },
    ],
  },
  smoky_bbq: {
    rating: 4.9,
    reviewCount: 745,
    wouldOrderAgainPct: 97,
    orderedToday: 53,
    hypeBadge: 'Pitmaster Pick',
    flavorTags: ['Hickory Glaze', 'Thick-Cut Bacon', 'Sharp Cheddar'],
    headlineQuote: 'Smoky, sweet, salty crunch—pure backyard BBQ perfection.',
    headlineAuthor: 'Samira T.',
    reviews: [
      {
        author: 'Samira T.',
        rating: 5,
        timeAgo: '31m ago',
        verifiedCombo: 'Double · Sharp Cheddar · Bacon',
        quote: 'Smoky, sweet, salty crunch—pure backyard BBQ perfection. Thick-cut bacon is caramelized just right.',
      },
      {
        author: 'Lucas G.',
        rating: 5,
        timeAgo: '1h ago',
        verifiedCombo: 'Triple · Spicy · + Jalapeños',
        quote: 'Added jalapeños to cut the smoky BBQ glaze and it turned into a 10/10 flavor bomb.',
      },
      {
        author: 'Nadia E.',
        rating: 5,
        timeAgo: '5h ago',
        verifiedCombo: 'Double · Cheddar · Crispy Onions',
        quote: 'Hearty, bold, and messy in the absolute best way. Worth every single napkin.',
      },
    ],
  },
};

export const SIDE_BUZZ: Record<SideId, { rating: number; tag: string; quote: string }> = {
  fries: { rating: 4.9, tag: 'Double-Fried Crunch', quote: 'Still crispy 15 minutes later—sea salt perfection.' },
  mashed_potato: { rating: 4.8, tag: 'Velvety & Buttery', quote: 'Silky roasted-garlic mash that steals the show.' },
  apple_pie: { rating: 4.9, tag: 'Served Warm', quote: 'Flaky cinnamon crust with warm spiced apples inside!' },
  cola: { rating: 4.8, tag: 'Ice-Cold Fizz', quote: 'Crisp fountain fizz over pebble ice.' },
  sprite: { rating: 4.7, tag: 'Zesty Refresh', quote: 'Bright lemon-lime cut for rich burgers.' },
  sparkling_water: { rating: 4.8, tag: 'Ultra-Crisp', quote: 'Chilled mineral sparkle with fresh lime.' },
  milkshake: { rating: 5.0, tag: 'Hand-Spun Favorite', quote: 'Thick, creamy, and mandatory with Crispy Fries!' },
};
