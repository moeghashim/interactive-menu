import type { JevDecisionTrace } from './menu';

export type CafeDrinkId = 'matcha' | 'karak_tea' | 'iced_tea' | 'latte' | 'cortado';
export type DrinkTemp = 'hot' | 'iced';
export type MilkOption = 'whole' | 'oat' | 'almond' | 'none';
export type SugarOption = 'none' | 'less' | 'regular' | 'extra';
export type CaffeineOption = 'regular' | 'decaf' | 'extra_shot';
export type TipPercent = 0 | 10 | 15 | 20;
export type CafeStage = 'ordering' | 'tip' | 'confirmed';
export type CafeDemoId = 'en-US' | 'en-EG' | 'ar-SA';

export interface CafeMenuItem {
  id: CafeDrinkId;
  name: string;
  shortName: string;
  tagline: string;
  price: number;
  image: string;
  defaults: {
    temp: DrinkTemp;
    milk: MilkOption;
    sugar: SugarOption;
    caffeine: CaffeineOption;
  };
}

export interface CafeOrderItem {
  id: string;
  drinkId: CafeDrinkId;
  temp: DrinkTemp;
  milk: MilkOption;
  sugar: SugarOption;
  caffeine: CaffeineOption;
  justUpdated?: Partial<Record<'temp' | 'milk' | 'sugar' | 'caffeine' | 'added', number>>;
}

export interface CafeDecideRequest {
  transcript: string;
  delta: string;
  order: CafeOrderItem[];
  stage: CafeStage;
  tipPercent: TipPercent | null;
  lastFocusedId?: string | null;
}

export interface CafeDecideResponse {
  order: CafeOrderItem[];
  stage: CafeStage;
  tipPercent: TipPercent | null;
  lastFocusedId: string | null;
  changed: boolean;
  consumedLength: number;
  latencyMs: number;
  mode: 'jev' | 'local';
  model: string;
  estimatedCostUsd: number;
  trace: JevDecisionTrace;
  summary?: string;
  baristaReply?: string;
}

export const CAFE_MENU: Record<CafeDrinkId, CafeMenuItem> = {
  matcha: {
    id: 'matcha',
    name: 'Matcha',
    shortName: 'Matcha',
    tagline: 'Ceremonial grade matcha whisked silky smooth',
    price: 5.5,
    image: '/cafe/matcha.jpg',
    defaults: {
      temp: 'iced',
      milk: 'oat',
      sugar: 'regular',
      caffeine: 'regular',
    },
  },
  karak_tea: {
    id: 'karak_tea',
    name: 'Karak Tea',
    shortName: 'Karak',
    tagline: 'Slow-simmered cardamom & saffron spiced milk tea',
    price: 4.5,
    image: '/cafe/karak-tea.jpg',
    defaults: {
      temp: 'hot',
      milk: 'whole',
      sugar: 'regular',
      caffeine: 'regular',
    },
  },
  iced_tea: {
    id: 'iced_tea',
    name: 'Iced Tea',
    shortName: 'Iced Tea',
    tagline: 'Crisp brewed amber tea with fresh lemon & mint',
    price: 4.0,
    image: '/cafe/iced-tea.jpg',
    defaults: {
      temp: 'iced',
      milk: 'none',
      sugar: 'less',
      caffeine: 'regular',
    },
  },
  latte: {
    id: 'latte',
    name: 'Latte',
    shortName: 'Latte',
    tagline: 'Double-shot espresso with velvety microfoam',
    price: 5.0,
    image: '/cafe/latte.jpg',
    defaults: {
      temp: 'hot',
      milk: 'whole',
      sugar: 'none',
      caffeine: 'regular',
    },
  },
  cortado: {
    id: 'cortado',
    name: 'Cortado',
    shortName: 'Cortado',
    tagline: 'Equal parts rich espresso & warm steamed milk',
    price: 4.5,
    image: '/cafe/cortado.jpg',
    defaults: {
      temp: 'hot',
      milk: 'whole',
      sugar: 'none',
      caffeine: 'regular',
    },
  },
};

export const CAFE_MENU_LIST: CafeMenuItem[] = [
  CAFE_MENU.matcha,
  CAFE_MENU.karak_tea,
  CAFE_MENU.iced_tea,
  CAFE_MENU.latte,
  CAFE_MENU.cortado,
];

export const TEMP_LABELS: Record<DrinkTemp, string> = {
  hot: 'Hot',
  iced: 'Iced',
};

export const MILK_LABELS: Record<MilkOption, string> = {
  whole: 'Whole milk',
  oat: 'Oat milk',
  almond: 'Almond milk',
  none: 'No milk',
};

export const SUGAR_LABELS: Record<SugarOption, string> = {
  none: 'No sugar',
  less: 'Less sugar',
  regular: 'Regular',
  extra: 'Extra sweet',
};

export const CAFFEINE_LABELS: Record<CaffeineOption, string> = {
  regular: 'Regular',
  decaf: 'Decaf',
  extra_shot: 'Extra shot',
};

export const TIP_OPTIONS: TipPercent[] = [0, 10, 15, 20];

export function getCafeItemPrice(item: CafeOrderItem): number {
  const base = CAFE_MENU[item.drinkId].price;
  const altMilk = item.milk === 'oat' || item.milk === 'almond' ? 0.75 : 0;
  const extraShot = item.caffeine === 'extra_shot' ? 1.25 : 0;
  return base + altMilk + extraShot;
}

export interface CafeDialogueTurn {
  speaker: 'seller' | 'buyer';
  text: string;
  gloss?: string;
}

export interface CafeDialogueScript {
  id: CafeDemoId;
  label: string;
  flag: string;
  rtl?: boolean;
  sellerVoice: string;
  buyerVoice: string;
  buyerStyle?: string;
  sellerStyle?: string;
  turns: CafeDialogueTurn[];
}

export const CAFE_DIALOGUES: Record<CafeDemoId, CafeDialogueScript> = {
  'en-US': {
    id: 'en-US',
    label: 'English',
    flag: '🇺🇸',
    sellerVoice: 'Aoede',
    buyerVoice: 'Puck',
    sellerStyle: 'Speak warmly like a friendly specialty coffee shop barista',
    buyerStyle: 'Speak casually like a customer ordering coffee at a cafe counter',
    turns: [
      {
        speaker: 'seller',
        text: 'Welcome to Jevtore Café! What can I get started for you today?',
      },
      {
        speaker: 'buyer',
        text: 'Hi! Can I get an iced Matcha with oat milk and less sugar?',
      },
      {
        speaker: 'seller',
        text: 'You got it—iced Matcha with oat milk and less sugar. Anything else?',
      },
      {
        speaker: 'buyer',
        text: 'Yes, add a hot Karak Tea with extra sugar and a decaf Cortado.',
      },
      {
        speaker: 'seller',
        text: 'Hot Karak Tea, extra sweet, and a decaf Cortado. Anything else?',
      },
      {
        speaker: 'buyer',
        text: "That's all, I'm done!",
      },
      {
        speaker: 'seller',
        text: 'Awesome! Before I send it to the bar, would you like to leave a tip today—10%, 15%, 20%, or no tip?',
      },
      {
        speaker: 'buyer',
        text: "Let's do 15 percent, thank you!",
      },
      {
        speaker: 'seller',
        text: 'Thank you so much! Your drinks are coming right up.',
      },
    ],
  },
  'en-EG': {
    id: 'en-EG',
    label: 'Egyptian EN',
    flag: '🇪🇬',
    sellerVoice: 'Aoede',
    buyerVoice: 'Fenrir',
    sellerStyle: 'Speak warmly like a friendly specialty coffee shop barista',
    buyerStyle:
      'Speak in English with a warm, authentic Egyptian Cairo accent, casual and friendly like an Egyptian customer ordering at a cafe',
    turns: [
      {
        speaker: 'seller',
        text: 'Welcome to Jevtore Café! What can I make for you today?',
      },
      {
        speaker: 'buyer',
        text: 'Hello my friend, give me one hot Karak Tea with extra sugar please.',
        gloss: 'Egyptian-accented English → Hot Karak Tea, Extra sweet',
      },
      {
        speaker: 'seller',
        text: 'One hot Karak Tea, extra sweet! Would you like anything else?',
      },
      {
        speaker: 'buyer',
        text: 'Yes, give me also one iced Latte with almond milk and extra shot.',
        gloss: 'Adding Iced Latte, Almond milk, Extra shot',
      },
      {
        speaker: 'seller',
        text: 'Iced Latte with almond milk and an extra shot! Anything else for you?',
      },
      {
        speaker: 'buyer',
        text: "Okay habibi, that's it, I finish!",
        gloss: 'Customer finished → Barista asks for tip',
      },
      {
        speaker: 'seller',
        text: 'Perfect! Would you like to leave a tip today—10%, 15%, 20%, or no tip?',
      },
      {
        speaker: 'buyer',
        text: 'Put 20 percent for you my friend!',
        gloss: '20% tip → Order Confirmed',
      },
      {
        speaker: 'seller',
        text: 'You are too kind! We will have your drinks ready right away.',
      },
    ],
  },
  'ar-SA': {
    id: 'ar-SA',
    label: 'Saudi',
    flag: '🇸🇦',
    rtl: true,
    sellerVoice: 'Aoede',
    buyerVoice: 'Orus',
    sellerStyle: 'Speak warmly in English like a friendly specialty coffee shop barista',
    buyerStyle: 'Speak naturally in Saudi Arabic like a customer ordering at a specialty cafe',
    turns: [
      {
        speaker: 'seller',
        text: 'Welcome to Jevtore Café! What can I make for you?',
      },
      {
        speaker: 'buyer',
        text: 'أبي شاهي كرك حار سكر زيادة لو سمحت',
        gloss: 'I want a hot Karak Tea with extra sugar please',
      },
      {
        speaker: 'seller',
        text: 'Hot Karak Tea, extra sweet! Anything else I can get you?',
      },
      {
        speaker: 'buyer',
        text: 'وأبي ماتشا بارد بحليب شوفان وسكر خفيف',
        gloss: 'And an iced Matcha with oat milk and less sugar',
      },
      {
        speaker: 'seller',
        text: 'Iced Matcha with oat milk and less sugar! Anything else?',
      },
      {
        speaker: 'buyer',
        text: 'خلاص، هذا كل شي!',
        gloss: "I'm done, that's everything!",
      },
      {
        speaker: 'seller',
        text: 'Great! Would you like to leave a tip today—10%, 15%, 20%, or no tip?',
      },
      {
        speaker: 'buyer',
        text: 'حط ١٥ بالمية يعطيك العافية',
        gloss: 'Put 15 percent, thank you!',
      },
      {
        speaker: 'seller',
        text: 'Thank you! Your order is confirmed and being prepared now.',
      },
    ],
  },
};

export const CAFE_DEMO_ORDER: CafeDemoId[] = ['en-US', 'en-EG', 'ar-SA'];
