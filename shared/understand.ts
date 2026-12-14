import type { MenuFile, MenuItem } from './menuFile';
import { emptyIntent, SHARED_TABLE, type Intent, type ItemRequest, type TableState } from './order';

interface Mention {
  start: number;
  end: number;
  kind: 'item' | 'choice' | 'extra' | 'rule' | 'allergen';
  id: string;
  group?: string;
}

const removeItemCues = ['remove', 'cancel', 'take off', 'take away', 'delete', 'drop the', 'شيل', 'الغ', 'ألغ', '빼', 'togli', 'quita'];
const withoutCues = ['no', 'without', 'hold the', 'minus', 'remove', 'skip', 'senza', 'sin', 'بدون', 'بلا', 'شيل'];
const withoutAfterCues = ['빼고', '빼', '없이', '제외'];
const partyCues = ["we're", 'we are', 'table for', 'party of', 'group of', 'there are', 'نحن', 'احنا'];
const inspectCues = [
  'what is in',
  "what's in",
  'whats in',
  'ingredients',
  'ingredient',
  'what does',
  'tell me about',
  'allerg',
  'contain',
  'مكونات',
  'وش في',
  'هل فيه',
  '재료',
  'ingredientes',
  'ingredienti',
];
const finishCues = [
  "i'm done",
  'im done',
  'i am done',
  "that's all",
  'thats all',
  "that's it",
  'thats it',
  'i finish',
  'nothing else',
  'place the order',
  'place my order',
  'send it',
  'basta così',
  'è tutto',
  'eso es todo',
  'es todo',
  'خلاص',
  'هذا كل شي',
  '다 됐어요',
  '주문할게요',
  '이게 다',
];
const clearCues = ['start over', 'clear the order', 'clear my order', 'cancel everything', 'cancel the order', 'from scratch'];
const yesCues = ['yes', 'yeah', 'yep', 'sure', 'please do', 'add it', 'go ahead', 'sí', 'si,', 'نعم', 'ايوه', 'أيوه', 'ايه', '네', '좋아요'];
const noCues = ['no thanks', 'no thank you', 'nope', 'not now', 'skip it', "don't add", 'لا', '아니요'];
const everythingCues = ['eat everything', 'eats everything', 'eat anything', 'show everything', 'show all', 'full menu', 'clear filters'];
const filterCues = ['only', 'keep', 'i eat', 'we eat', "i'm", 'i am', 'show', 'remove anything', 'nothing with', 'allergic', 'آكل', 'بدون', 'شيل'];

const numberWords: Record<string, number> = {
  a: 1,
  an: 1,
  one: 1,
  single: 1,
  two: 2,
  couple: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  uno: 1,
  una: 1,
  due: 2,
  dos: 2,
  tre: 3,
  tres: 3,
  واحد: 1,
  ثنين: 2,
  اثنين: 2,
  하나: 1,
  두: 2,
  세: 3,
};

const latin = /^[\p{Script=Latin}\p{N}\s'’.-]+$/u;

function normalize(text: string): string {
  return ` ${text.toLowerCase().replace(/[’`]/g, "'").replace(/[^\p{L}\p{N}'%\s-]+/gu, ' ').replace(/\s+/g, ' ').trim()} `;
}

function find(text: string, term: string, from = 0): number {
  const needle = normalize(term).trim();
  if (!needle) return -1;
  if (!latin.test(needle)) return text.indexOf(needle, from);
  let at = text.indexOf(needle, from);
  while (at >= 0) {
    const before = text[at - 1] ?? ' ';
    const after = text[at + needle.length] ?? ' ';
    if (!/[\p{L}\p{N}]/u.test(before) && !/[\p{L}\p{N}]/u.test(after)) return at;
    at = text.indexOf(needle, at + 1);
  }
  return -1;
}

function has(text: string, cues: string[]): boolean {
  return cues.some((cue) => find(text, cue) >= 0);
}

function spaced(id: string): string {
  return id.replace(/_/g, ' ');
}

function termsFor(menu: MenuFile): Array<{ term: string; mention: Omit<Mention, 'start' | 'end'> }> {
  const terms: Array<{ term: string; mention: Omit<Mention, 'start' | 'end'> }> = [];
  for (const item of menu.items) {
    for (const term of [item.name, item.shortName, ...(item.aliases ?? [])]) terms.push({ term, mention: { kind: 'item', id: item.id } });
  }
  for (const group of menu.optionGroups ?? []) {
    for (const choice of group.choices) {
      for (const term of [choice.label, ...(choice.aliases ?? [])]) {
        terms.push({ term, mention: { kind: 'choice', id: choice.id, group: group.id } });
      }
    }
  }
  for (const extra of menu.extras ?? []) {
    for (const term of [extra.label, spaced(extra.id), ...(extra.aliases ?? [])]) terms.push({ term, mention: { kind: 'extra', id: extra.id } });
  }
  for (const rule of menu.dietaryRules ?? []) {
    for (const term of [rule.label, spaced(rule.id), ...(rule.aliases ?? [])]) terms.push({ term, mention: { kind: 'rule', id: rule.id } });
  }
  for (const allergen of menu.allergens ?? []) {
    for (const term of [allergen.label, spaced(allergen.id), ...(allergen.aliases ?? [])]) {
      terms.push({ term, mention: { kind: 'allergen', id: allergen.id } });
    }
  }
  return terms.sort((a, b) => normalize(b.term).length - normalize(a.term).length);
}

/** Every menu word in the text, longest first, without overlaps, in reading order */
function mentionsIn(menu: MenuFile, text: string): Mention[] {
  const taken: boolean[] = [];
  const found: Mention[] = [];
  for (const { term, mention } of termsFor(menu)) {
    const length = normalize(term).trim().length;
    let at = find(text, term);
    while (at >= 0) {
      if (!taken.slice(at, at + length).some(Boolean)) {
        for (let i = at; i < at + length; i++) taken[i] = true;
        found.push({ ...mention, start: at, end: at + length });
      }
      at = find(text, term, at + 1);
    }
  }
  found.sort((a, b) => a.start - b.start);
  return found.filter((m, i) => {
    const previous = found[i - 1];
    return !(previous && previous.kind === m.kind && previous.id === m.id && text.slice(previous.end, m.start).trim() === '');
  });
}

function cueNear(text: string, mention: Mention, cues: string[], afterCues: string[] = []): boolean {
  const words = text.slice(Math.max(0, mention.start - 16), mention.start).trim().split(' ');
  const lastTwo = ` ${words.slice(-2).join(' ')} `;
  if (cues.some((cue) => find(lastTwo, cue) >= 0 || (!latin.test(cue) && lastTwo.includes(cue)))) return true;
  const next = text.slice(mention.end, mention.end + 10).trim().split(' ')[0] ?? '';
  return afterCues.some((cue) => next.startsWith(cue));
}

function quantityBefore(text: string, mention: Mention): number {
  const words = text.slice(Math.max(0, mention.start - 24), mention.start).trim().split(' ');
  for (const word of words.filter((w) => !['of', 'the'].includes(w)).slice(-2).reverse()) {
    if (/^\d+$/.test(word)) return Math.min(20, Number(word));
    if (word in numberWords) return numberWords[word];
  }
  return 1;
}

function offers(item: MenuItem, mention: Mention): boolean {
  if (mention.kind === 'choice') return Boolean(mention.group && mention.group in (item.options ?? {}));
  if (mention.kind === 'extra') return [...(item.extras ?? []), ...(item.defaultExtras ?? [])].includes(mention.id);
  return false;
}

function guestTarget(menu: MenuFile, state: TableState, phrase: string): string[] | null {
  if (state.guests.length === 0) {
    return has(phrase, ['to share', 'for the table', 'shared']) ? [SHARED_TABLE] : null;
  }
  if (has(phrase, ['to share', 'for the table', 'shared', 'for everyone to share'])) return [SHARED_TABLE];
  const otherAdults = /for (?:the )?other (\w+ )?adults?/.exec(phrase) ?? /for the (?:other|rest)/.exec(phrase);
  if (otherAdults) {
    return state.guests.filter((g) => g.kind === 'adult' && g.rules.length === 0 && g.avoid.length === 0).map((g) => g.id);
  }
  if (has(phrase, ['for the kid', 'for the kids', 'for my kid', 'for the child', 'للولد', 'للطفل'])) {
    return state.guests.filter((g) => g.kind === 'kid').slice(0, 1).map((g) => g.id);
  }
  const numbered = /for (adult|kid|guest) (\d+)/.exec(phrase);
  if (numbered) {
    const id = `${numbered[1] === 'guest' ? 'adult' : numbered[1]}_${numbered[2]}`;
    if (state.guests.some((g) => g.id === id)) return [id];
  }
  if (/for (?:the )?(?:adult|one|person|guest) who/.test(phrase)) {
    const restricted = state.guests.find((g) => g.rules.length > 0 || g.avoid.length > 0);
    if (restricted) return [restricted.id];
  }
  for (const rule of menu.dietaryRules ?? []) {
    const named = [rule.label, ...(rule.aliases ?? [])].map((word) => `for the ${word}`);
    const guest = state.guests.find((g) => g.rules.includes(rule.id));
    if (guest && has(phrase, named)) return [guest.id];
  }
  if (has(phrase, ['for me', 'for myself'])) return [state.guests[0].id];
  return null;
}

function partyIn(menu: MenuFile, text: string, mentions: Mention[]): Intent['party'] {
  const count = (pattern: RegExp) => {
    const match = pattern.exec(text);
    if (!match) return 0;
    return /^\d+$/.test(match[1]) ? Number(match[1]) : (numberWords[match[1]] ?? 0);
  };
  let adults = count(/(\w+) adults?/);
  const kids = count(/(\w+) (?:kids?|children|child)/);
  const total = count(/(?:we're|we are|party of|table for) (\w+)/);
  if (!adults && !kids && !total) return null;
  if (!adults) adults = Math.max(1, total - kids);
  const restricted = /one (?:of us|adult|person|guest)|one (?:doesn't|does not|only)/.test(text)
    ? mentions.filter((m) => m.kind === 'rule').map((m) => m.id)
    : [];
  return { adults, kids, restricted: menu.dietaryRules ? restricted : [] };
}

/** Works out what the guest asked for using the menu's own words. Used when Jev isn't available. */
export function understandLocally(menu: MenuFile, state: TableState, speech: string): Intent {
  const intent = emptyIntent();
  const text = normalize(speech);
  const mentions = mentionsIn(menu, text);
  const items = mentions.filter((m) => m.kind === 'item');

  if (has(text, clearCues)) intent.clear = true;
  if (has(text, finishCues)) intent.finish = true;

  if (state.guests.length === 0 || has(text, partyCues)) intent.party = partyIn(menu, text, mentions);
  if (intent.party) return intent;

  const answeringSpotlight = state.inspectedItemId && items.length === 0;
  if (answeringSpotlight && has(text, noCues)) intent.dismissInspected = true;
  else if (answeringSpotlight && has(text, yesCues)) intent.confirmInspected = true;

  if (has(text, everythingCues)) {
    intent.removeRules = [...state.rules];
    intent.removeAvoid = [...state.avoid];
    const open = state.guests.find((g) => g.rules.length === 0 && g.avoid.length === 0);
    if (open) intent.activeGuestId = open.id;
  } else if (items.length === 0 || !has(text, ['for the', 'who'])) {
    const rules = mentions.filter((m) => m.kind === 'rule').map((m) => m.id);
    const allergens = mentions.filter((m) => m.kind === 'allergen').map((m) => m.id);
    const asking = has(text, inspectCues) && items.length > 0;
    if (!asking && (rules.length || allergens.length) && (items.length === 0 || has(text, filterCues))) {
      intent.addRules = rules;
      intent.addAvoid = allergens;
    }
  }

  const before = (items[0]?.start ?? text.length);
  const leading = mentions.filter((m) => {
    if (m.end > before || (m.kind !== 'choice' && m.kind !== 'extra')) return false;
    const gap = text.slice(m.end, before);
    return gap.length >= 24 || / and |,| with | و/.test(` ${gap} `);
  });
  const focus = state.order.find((l) => l.id === state.focusLineId) ?? state.order.at(-1);
  const focusItem = focus ? menu.items.find((i) => i.id === focus.itemId) : undefined;
  const update = { options: {} as Record<string, string>, addExtras: [] as string[], removeExtras: [] as string[] };
  const collect = (target: MenuItem, found: Mention[], into: typeof update) => {
    for (const mention of found) {
      if (!offers(target, mention)) continue;
      if (mention.kind === 'choice' && mention.group) into.options[mention.group] = mention.id;
      if (mention.kind === 'extra') {
        if (cueNear(text, mention, withoutCues, withoutAfterCues)) into.removeExtras.push(mention.id);
        else into.addExtras.push(mention.id);
      }
    }
  };
  if (focusItem && leading.length) collect(focusItem, leading, update);

  const gaps = items.map((m, i) => text.slice(m.end, items[i + 1]?.start ?? text.length));
  const named: (string[] | null)[] = [];
  let gapIsLead = true;
  items.forEach((mention, i) => {
    const lead = gapIsLead ? guestTarget(menu, state, i === 0 ? text.slice(0, mention.start) : gaps[i - 1]) : null;
    const trail = lead ? null : guestTarget(menu, state, gaps[i]);
    named.push(lead ?? trail);
    gapIsLead = !trail;
  });
  for (let i = items.length - 2; i >= 0; i--) {
    if (!named[i] && named[i + 1] && ['and', 'و'].includes(gaps[i].trim())) named[i] = named[i + 1];
  }
  let guests: string[] = [];
  items.forEach((mention, index) => {
    guests = named[index] ?? guests;
    const item = menu.items.find((i) => i.id === mention.id);
    if (!item) return;
    if (has(text.slice(Math.max(0, mention.start - 40), mention.start), inspectCues) || (has(text, inspectCues) && items.length === 1)) {
      intent.inspect = item.id;
      return;
    }
    if (cueNear(text, mention, removeItemCues)) {
      intent.remove.push(item.id);
      return;
    }
    const ownedBy = (m: Mention) => {
      const nextItem = items.find((i) => i.start >= m.end);
      const gap = nextItem ? text.slice(m.end, nextItem.start) : '';
      return nextItem && gap.length < 24 && !/ and |,| with | و/.test(` ${gap} `) ? nextItem : items.filter((i) => i.end <= m.start).at(-1);
    };
    const segmentMentions = mentions.filter((m) => (m.kind === 'choice' || m.kind === 'extra') && ownedBy(m) === mention);
    const ordered = state.order.some((l) => l.itemId === item.id);
    const changing = ordered && has(text.slice(Math.max(0, mention.start - 20), mention.start), ['make', 'change', 'switch', 'خله', '바꿔']);
    if (changing) {
      collect(item, segmentMentions, update);
      return;
    }
    const request: ItemRequest = {
      itemId: item.id,
      quantity: quantityBefore(text, mention),
      options: {},
      addExtras: [],
      removeExtras: [],
      guestIds: guests.length > 1 || (guests[0] && guests[0] !== state.activeGuestId) ? guests : [],
    };
    const into = { options: request.options, addExtras: request.addExtras, removeExtras: request.removeExtras };
    collect(item, segmentMentions, into);
    if (guests.length === 1 && guests[0] !== state.activeGuestId) {
      request.guestIds = Array.from({ length: request.quantity }, () => guests[0]);
    }
    intent.add.push(request);
  });

  if (items.length === 0 && focusItem) collect(focusItem, mentions.filter((m) => !leading.includes(m)), update);
  if (Object.keys(update.options).length || update.addExtras.length || update.removeExtras.length) intent.update = update;
  return intent;
}
