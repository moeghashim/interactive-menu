export type ThemeId = 'burgers' | 'cafe' | 'cantina';

export const THEMES: ThemeId[] = ['burgers', 'cafe', 'cantina'];

export interface Choice {
  id: string;
  label: string;
  /** Compact label for tight controls, such as 50% */
  short?: string;
  /** Price of this choice relative to the others in its group. Only differences from the item's default count. */
  price?: number;
  /** Other words guests use for it, in any language */
  aliases?: string[];
}

export interface OptionGroup {
  id: string;
  label: string;
  choices: Choice[];
}

export interface Extra {
  id: string;
  label: string;
  /** Added to the price when a guest adds it to an item that doesn't include it by default */
  price?: number;
  aliases?: string[];
}

export interface Tag {
  id: string;
  label: string;
  aliases?: string[];
}

export interface Review {
  author: string;
  rating: number;
  timeAgo: string;
  detail?: string;
  quote: string;
}

export interface Buzz {
  rating: number;
  reviewCount?: number;
  wouldOrderAgainPct?: number;
  orderedToday?: number;
  badge?: string;
  flavorTags?: string[];
  quote?: string;
  quoteAuthor?: string;
  reviews?: Review[];
}

export interface PhotoVariant {
  photo: string;
  /** Every listed option must match, every extra in `with` must be on, and every extra in `without` must be off */
  options?: Record<string, string>;
  with?: string[];
  without?: string[];
}

export type SectionKind = 'featured' | 'side' | 'drink' | 'course';

export interface Section {
  id: string;
  name: string;
  kind: SectionKind;
}

export interface MenuItem {
  id: string;
  section: string;
  name: string;
  shortName: string;
  description: string;
  price: number;
  photo: string;
  aliases?: string[];
  /** Option groups this item offers, mapped to the default choice */
  options?: Record<string, string>;
  /** Extras this item offers, and which come on it by default */
  extras?: string[];
  defaultExtras?: string[];
  photoVariants?: PhotoVariant[];
  /** Dietary rule ids this item satisfies, such as halal or vegan */
  dietary?: string[];
  /** Allergen ids this item contains */
  allergens?: string[];
  ingredients?: string[];
  note?: string;
  calories?: number;
  /** Labels shown on the card, such as Gluten-Free */
  tags?: string[];
  buzz?: Buzz;
}

export interface DemoLine {
  speaker: 'guest' | 'staff';
  text: string;
  gloss?: string;
}

export interface Demo {
  id: string;
  label: string;
  flag: string;
  lang: string;
  rtl?: boolean;
  guestVoice?: string;
  staffVoice?: string;
  guestStyle?: string;
  staffStyle?: string;
  lines: DemoLine[];
}

export interface Restaurant {
  slug: string;
  name: string;
  /** Short name for the header, defaults to name */
  brand?: string;
  currency: string;
  headline: string;
  subheadline: string;
  /** What the staff voice is called, such as Barista */
  staffLabel?: string;
  /** First thing staff says */
  greeting?: string;
  /** Hint shown under the filters in the cantina theme */
  hint?: string;
}

export interface MenuFile {
  theme: ThemeId;
  restaurant: Restaurant;
  sections: Section[];
  items: MenuItem[];
  optionGroups?: OptionGroup[];
  extras?: Extra[];
  dietaryRules?: Tag[];
  allergens?: Tag[];
  demos?: Demo[];
}

function fail(message: string): never {
  throw new Error(`Menu file: ${message}`);
}

/** Checks that every reference in a menu file points at something that exists */
export function checkMenuFile(menu: MenuFile): MenuFile {
  if (!THEMES.includes(menu.theme)) fail(`theme must be one of ${THEMES.join(', ')}`);
  if (!menu.restaurant?.name || !menu.restaurant.slug) fail('restaurant needs a name and slug');
  if (!/^[A-Z]{3}$/.test(menu.restaurant.currency ?? '')) fail('restaurant currency must be a code such as USD');
  const sections = new Set(menu.sections.map((s) => s.id));
  const groups = new Map((menu.optionGroups ?? []).map((g) => [g.id, g]));
  const extras = new Set((menu.extras ?? []).map((e) => e.id));
  const rules = new Set((menu.dietaryRules ?? []).map((r) => r.id));
  const allergens = new Set((menu.allergens ?? []).map((a) => a.id));
  const ids = new Set<string>();
  if (menu.items.length === 0) fail('add at least one item');
  for (const item of menu.items) {
    if (ids.has(item.id)) fail(`two items share the id ${item.id}`);
    ids.add(item.id);
    if (!sections.has(item.section)) fail(`${item.name} is in a section that doesn't exist: ${item.section}`);
    if (typeof item.price !== 'number' || item.price < 0) fail(`${item.name} needs a price`);
    for (const [groupId, choiceId] of Object.entries(item.options ?? {})) {
      const group = groups.get(groupId);
      if (!group) fail(`${item.name} uses an option group that doesn't exist: ${groupId}`);
      if (!group.choices.some((c) => c.id === choiceId)) fail(`${item.name} defaults ${groupId} to unknown ${choiceId}`);
    }
    for (const extra of [...(item.extras ?? []), ...(item.defaultExtras ?? [])]) {
      if (!extras.has(extra)) fail(`${item.name} uses an extra that doesn't exist: ${extra}`);
    }
    for (const rule of item.dietary ?? []) if (!rules.has(rule)) fail(`${item.name} has unknown dietary rule ${rule}`);
    for (const allergen of item.allergens ?? []) {
      if (!allergens.has(allergen)) fail(`${item.name} has unknown allergen ${allergen}`);
    }
  }
  return menu;
}

export function itemById(menu: MenuFile, id: string): MenuItem {
  const item = menu.items.find((i) => i.id === id);
  if (!item) throw new Error(`No menu item ${id}`);
  return item;
}

export function groupById(menu: MenuFile, id: string): OptionGroup | undefined {
  return menu.optionGroups?.find((g) => g.id === id);
}

export function choiceLabel(menu: MenuFile, groupId: string, choiceId: string): string {
  return groupById(menu, groupId)?.choices.find((c) => c.id === choiceId)?.label ?? choiceId;
}

export function extraLabel(menu: MenuFile, id: string): string {
  return menu.extras?.find((e) => e.id === id)?.label ?? id;
}

export function tagLabel(tags: Tag[] | undefined, id: string): string {
  return tags?.find((t) => t.id === id)?.label ?? id;
}

export function itemsInSection(menu: MenuFile, sectionId: string): MenuItem[] {
  return menu.items.filter((i) => i.section === sectionId);
}

export function sectionsOfKind(menu: MenuFile, kind: SectionKind): Section[] {
  return menu.sections.filter((s) => s.kind === kind);
}

export function formatMoney(menu: MenuFile, amount: number): string {
  return new Intl.NumberFormat('en', {
    style: 'currency',
    currency: menu.restaurant.currency,
    currencyDisplay: 'narrowSymbol',
  }).format(amount);
}

/** Dietary rules and allergens a dish breaks, as labels; empty when it is safe */
export function exclusionReasons(menu: MenuFile, item: MenuItem, rules: string[], avoid: string[]): string[] {
  const reasons: string[] = [];
  for (const rule of rules) {
    if (!(item.dietary ?? []).includes(rule)) reasons.push(`Not ${tagLabel(menu.dietaryRules, rule)}`);
  }
  for (const allergen of avoid) {
    if ((item.allergens ?? []).includes(allergen)) reasons.push(`Contains ${tagLabel(menu.allergens, allergen)}`);
  }
  return reasons;
}
