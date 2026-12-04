import type { JevDecisionTrace } from './menu';

export type MexicanDishId =
  | 'guacamole'
  | 'elote'
  | 'birria_tacos'
  | 'mole_poblano'
  | 'churros'
  | 'tres_leches';

export type DishCategory = 'appetizer' | 'meal' | 'dessert';
export type AllergenId = 'nuts' | 'dairy' | 'gluten' | 'egg' | 'sesame';
export type DietaryRuleId = 'halal' | 'kosher' | 'no_alcohol' | 'no_pork' | 'vegan';
export type MexicanSpice = 'mild' | 'medium' | 'spicy';
export type MeatDoneness = 'medium_rare' | 'medium' | 'well_done';
export type MexicanDemoId = 'en-US' | 'es-MX' | 'ar-SA';

export interface MexicanDish {
  id: MexicanDishId;
  category: DishCategory;
  name: string;
  shortName: string;
  price: number;
  calories: number;
  spice: 'Mild' | 'Medium' | 'Spicy';
  isMeat: boolean;
  containsPork: boolean;
  containsAlcohol: boolean;
  isKosher: boolean;
  image: string;
  description: string;
  ingredients: string[];
  allergens: AllergenId[];
  dietaryTags: string[];
  chefNote: string;
}

export interface TableGuest {
  id: string; // e.g. 'adult_1', 'adult_2', 'kid_1'
  label: string; // e.g. 'Adult 1', 'Kid 1'
  kind: 'adult' | 'kid';
  rules: DietaryRuleId[];
  avoidAllergens: AllergenId[];
}

export interface MexicanOrderItem {
  id: string;
  dishId: MexicanDishId;
  quantity: number;
  spice: MexicanSpice;
  doneness?: MeatDoneness;
  includePork?: boolean;
  /** 'shared' for table-sharing, or a TableGuest.id like 'adult_1' / 'kid_1' */
  assignedTo: string;
  justUpdated?: number;
}

export interface MexicanDecideRequest {
  transcript: string;
  delta: string;
  order: MexicanOrderItem[];
  guests: TableGuest[];
  activeGuestId: string;
  inspectedDishId: MexicanDishId | null;
  avoidAllergens: AllergenId[];
  dietaryRules: DietaryRuleId[];
}

export interface MexicanDecideResponse {
  order: MexicanOrderItem[];
  guests: TableGuest[];
  activeGuestId: string;
  inspectedDishId: MexicanDishId | null;
  avoidAllergens: AllergenId[];
  dietaryRules: DietaryRuleId[];
  orderFinished: boolean;
  answerBanner: string | null;
  changed: boolean;
  consumedLength: number;
  latencyMs: number;
  mode: 'jev' | 'local';
  model: string;
  estimatedCostUsd: number;
  trace: JevDecisionTrace;
  summary?: string;
}

export const DIETARY_RULE_LABELS: Record<DietaryRuleId, string> = {
  halal: 'Halal',
  kosher: 'Kosher',
  no_alcohol: 'No Alcohol',
  no_pork: 'No Pork',
  vegan: 'Vegan',
};

export const DIETARY_RULE_LIST: DietaryRuleId[] = [
  'halal',
  'kosher',
  'no_alcohol',
  'no_pork',
  'vegan',
];

export const MEXICAN_SPICE_LABELS: Record<MexicanSpice, string> = {
  mild: 'Mild',
  medium: 'Medium',
  spicy: 'Spicy',
};

export const DONENESS_LABELS: Record<MeatDoneness, string> = {
  medium_rare: 'Med-Rare',
  medium: 'Medium',
  well_done: 'Well Done',
};

export const ALLERGEN_LABELS: Record<AllergenId, string> = {
  nuts: 'Nuts / Peanuts',
  dairy: 'Dairy',
  gluten: 'Gluten (Wheat)',
  egg: 'Egg',
  sesame: 'Sesame',
};

export const ALLERGEN_LIST: AllergenId[] = ['nuts', 'dairy', 'gluten', 'egg', 'sesame'];

export const MEXICAN_MENU: Record<MexicanDishId, MexicanDish> = {
  guacamole: {
    id: 'guacamole',
    category: 'appetizer',
    name: 'Tableside Guacamole',
    shortName: 'Guacamole',
    price: 10.5,
    calories: 340,
    spice: 'Mild',
    isMeat: false,
    containsPork: false,
    containsAlcohol: false,
    isKosher: true,
    image: '/mexican/guacamole.jpg',
    description: 'Hand-mashed Hass avocados with roasted jalapeño & warm corn totopos.',
    ingredients: [
      'Hass avocados',
      'Roasted jalapeño',
      'Fresh lime juice',
      'White onion',
      'Roma tomato',
      'Cilantro',
      'Sea salt',
      '100% stone-ground corn tortilla chips',
    ],
    allergens: [],
    dietaryTags: ['Halal', 'Kosher', 'Vegan', 'Gluten-Free', 'Dairy-Free', 'Nut-Free'],
    chefNote: 'Naturally free of all top allergens, pork, and alcohol.',
  },
  elote: {
    id: 'elote',
    category: 'appetizer',
    name: 'Elote Street Corn',
    shortName: 'Elote',
    price: 9.0,
    calories: 390,
    spice: 'Medium',
    isMeat: false,
    containsPork: false,
    containsAlcohol: false,
    isKosher: true,
    image: '/mexican/elote.jpg',
    description: 'Fire-charred sweet corn tossed with chipotle crema, cotija & tajín.',
    ingredients: [
      'Fire-charred sweet corn',
      'Aged Cotija cheese (milk)',
      'Chipotle crema (mayonnaise & sour cream)',
      'Tajín chili-lime seasoning',
      'Fresh cilantro',
      'Lime wedge',
    ],
    allergens: ['dairy', 'egg'],
    dietaryTags: ['Halal', 'Kosher', 'Vegetarian', 'Gluten-Free', 'Nut-Free'],
    chefNote: 'Contains dairy (Cotija & crema) and egg. No pork, no alcohol.',
  },
  birria_tacos: {
    id: 'birria_tacos',
    category: 'meal',
    name: 'Birria Quesa-Tacos',
    shortName: 'Birria Tacos',
    price: 16.5,
    calories: 680,
    spice: 'Medium',
    isMeat: true,
    containsPork: true,
    containsAlcohol: false,
    isKosher: false,
    image: '/mexican/birria-tacos.jpg',
    description: '3 crispy chile-dipped corn tacos with braised beef & pork carnitas, Oaxaca cheese & consommé.',
    ingredients: [
      'Slow-braised beef chuck & pork carnitas',
      'Guajillo & ancho chiles',
      'Melted Oaxaca cheese (milk)',
      'Nixtamalized corn tortillas',
      'White onion & cilantro',
      'Rich birria consommé',
      'Mexican oregano & bay leaf',
    ],
    allergens: ['dairy'],
    dietaryTags: ['Gluten-Free', 'Nut-Free'],
    chefNote: 'Traditional recipe includes pork carnitas and mixes meat with Oaxaca cheese (not Kosher / not Halal unless ordered beef-only).',
  },
  mole_poblano: {
    id: 'mole_poblano',
    category: 'meal',
    name: 'Chicken Mole Poblano',
    shortName: 'Chicken Mole',
    price: 19.0,
    calories: 740,
    spice: 'Medium',
    isMeat: true,
    containsPork: false,
    containsAlcohol: false,
    isKosher: true,
    image: '/mexican/mole-poblano.jpg',
    description: 'Braised halal chicken glazed in rich 24-ingredient Oaxacan chocolate-chile mole.',
    ingredients: [
      'Braised chicken thigh (Halal & Kosher-certified)',
      'Pasilla, mulato & ancho chiles',
      'Oaxacan dark chocolate',
      'Toasted peanuts',
      'Blanched almonds',
      'Toasted sesame seeds',
      'Raisins, plantain & cinnamon',
      'Cilantro-lime rice & corn tortillas',
    ],
    allergens: ['nuts', 'sesame'],
    dietaryTags: ['Halal', 'Kosher', 'Gluten-Free', 'Dairy-Free'],
    chefNote: 'Warning: Mole sauce contains toasted peanuts, almonds & sesame seeds. No pork, no dairy, no alcohol.',
  },
  churros: {
    id: 'churros',
    category: 'dessert',
    name: 'Churros con Cajeta',
    shortName: 'Churros',
    price: 8.5,
    calories: 460,
    spice: 'Mild',
    isMeat: false,
    containsPork: false,
    containsAlcohol: false,
    isKosher: true,
    image: '/mexican/churros.jpg',
    description: 'Crisp cinnamon-sugar pastry sticks with warm goat-milk cajeta caramel.',
    ingredients: [
      'Wheat flour choux pastry',
      'Eggs & unsalted butter',
      'Cinnamon & raw cane sugar',
      'Warm cajeta (caramelized goat milk)',
      'Dark Mexican chocolate dip',
    ],
    allergens: ['gluten', 'dairy', 'egg'],
    dietaryTags: ['Halal', 'Kosher', 'Vegetarian', 'Nut-Free'],
    chefNote: 'Contains wheat gluten, dairy, and egg. Alcohol-free and nut-free.',
  },
  tres_leches: {
    id: 'tres_leches',
    category: 'dessert',
    name: 'Rum Tres Leches Cake',
    shortName: 'Tres Leches',
    price: 9.5,
    calories: 510,
    spice: 'Mild',
    isMeat: false,
    containsPork: false,
    containsAlcohol: true,
    isKosher: true,
    image: '/mexican/tres-leches.jpg',
    description: 'Sponge cake soaked in three milks & aged dark rum with vanilla bean cream.',
    ingredients: [
      'Wheat flour sponge cake',
      'Whole eggs',
      'Evaporated & condensed milk',
      'Heavy whipping cream',
      'Aged Mexican dark rum (alcohol)',
      'Madagascar vanilla bean & strawberries',
    ],
    allergens: ['gluten', 'dairy', 'egg'],
    dietaryTags: ['Kosher', 'Vegetarian', 'Nut-Free'],
    chefNote: 'Contains alcohol (aged dark rum soak), dairy, wheat gluten, and egg. Not Halal.',
  },
};

export const MEXICAN_MENU_LIST: MexicanDish[] = [
  MEXICAN_MENU.guacamole,
  MEXICAN_MENU.elote,
  MEXICAN_MENU.birria_tacos,
  MEXICAN_MENU.mole_poblano,
  MEXICAN_MENU.churros,
  MEXICAN_MENU.tres_leches,
];

export function getDishExclusionReasons(
  dish: MexicanDish,
  avoidAllergens: AllergenId[],
  dietaryRules: DietaryRuleId[],
): string[] {
  const reasons: string[] = [];
  if (dietaryRules.includes('halal')) {
    if (dish.containsPork) reasons.push('Contains Pork');
    if (dish.containsAlcohol) reasons.push('Contains Alcohol');
  }
  if (dietaryRules.includes('kosher') && !dish.isKosher) {
    reasons.push(dish.containsPork ? 'Not Kosher (Pork + Dairy)' : 'Not Kosher');
  }
  if (dietaryRules.includes('no_alcohol') && dish.containsAlcohol && !reasons.includes('Contains Alcohol')) {
    reasons.push('Contains Alcohol');
  }
  if (dietaryRules.includes('no_pork') && dish.containsPork && !reasons.includes('Contains Pork')) {
    reasons.push('Contains Pork');
  }
  if (dietaryRules.includes('vegan') && !dish.dietaryTags.includes('Vegan')) {
    reasons.push('Not Vegan');
  }
  for (const a of dish.allergens) {
    if (avoidAllergens.includes(a)) {
      reasons.push(`Contains ${ALLERGEN_LABELS[a]}`);
    }
  }
  return reasons;
}

export function isDishSafe(
  dish: MexicanDish,
  avoidAllergens: AllergenId[],
  dietaryRules: DietaryRuleId[],
): boolean {
  return getDishExclusionReasons(dish, avoidAllergens, dietaryRules).length === 0;
}

export interface MexicanDemoScript {
  id: MexicanDemoId;
  label: string;
  flag: string;
  rtl?: boolean;
  voice: string;
  ttsStyle?: string;
  clauses: Array<{ text: string; gloss?: string }>;
}

export const MEXICAN_DEMOS: Record<MexicanDemoId, MexicanDemoScript> = {
  'en-US': {
    id: 'en-US',
    label: 'Family Table',
    flag: '🇺🇸',
    voice: 'Puck',
    ttsStyle: 'Speak naturally like a friendly parent ordering for a group of three adults and one kid at a Mexican restaurant',
    clauses: [
      {
        text: "We're three adults and one kid, and one adult doesn't eat pork.",
        gloss: 'Sets up Table: Adult 1 (No Pork), Adult 2, Adult 3, Kid 1',
      },
      {
        text: "Let's get Guacamole and Elote to share for the table.",
        gloss: 'Assigns Guacamole & Elote → Shared Table',
      },
      {
        text: 'For the kid, mild Churros. And for the adult who does not eat pork, Chicken Mole well done and spicy.',
        gloss: 'Assigns Mild Churros → Kid 1 · Spicy Well-Done Mole → Adult 1 (No Pork)',
      },
      {
        text: "For the other two adults, Birria Tacos with pork, medium. That's all, I'm done!",
        gloss: 'Assigns Birria Tacos → Adult 2 & Adult 3 → Table Receipt Confirmed',
      },
    ],
  },
  'es-MX': {
    id: 'es-MX',
    label: 'Kosher Demo',
    flag: '✡️',
    voice: 'Aoede',
    ttsStyle: 'Speak clearly and warmly like a diner checking kosher options and ordering at a Mexican restaurant',
    clauses: [
      {
        text: 'I keep kosher—please remove anything that is not kosher.',
        gloss: 'Activates Kosher filter → Removes Birria (Pork + Meat/Dairy)',
      },
      {
        text: 'What are the ingredients in the Elote Street Corn?',
        gloss: 'Inspecting Elote → Shows Cotija cheese, crema, Gluten-Free & Kosher',
      },
      {
        text: 'Great! Add Guacamole, Elote, and Chicken Mole medium rare and mild. I am done!',
        gloss: 'Adds Guacamole, Elote & Medium-Rare Mild Mole → Order Confirmed',
      },
    ],
  },
  'ar-SA': {
    id: 'ar-SA',
    label: 'Saudi',
    flag: '🇸🇦',
    rtl: true,
    voice: 'Orus',
    ttsStyle: 'Speak naturally in Saudi Arabic like a customer asking for halal and no alcohol at a Mexican restaurant',
    clauses: [
      {
        text: 'أنا آكل حلال وبدون كحول، شيل أي شي فيه خنزير أو كحول.',
        gloss: 'I eat Halal and no alcohol, remove anything with pork or alcohol.',
      },
      {
        text: 'وش مكونات تشيكن مولي؟ هل فيه مكسرات؟',
        gloss: 'What are the ingredients in Chicken Mole? Does it have nuts?',
      },
      {
        text: 'أبي غواكامولي وإلوتي وتشوروز. خلاص!',
        gloss: "I want Guacamole, Elote, and Churros. I'm done!",
      },
    ],
  },
};

export const MEXICAN_DEMO_ORDER: MexicanDemoId[] = ['en-US', 'es-MX', 'ar-SA'];
