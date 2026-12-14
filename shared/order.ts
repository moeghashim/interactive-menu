import {
  choiceLabel,
  exclusionReasons,
  extraLabel,
  groupById,
  itemById,
  tagLabel,
  type MenuFile,
  type MenuItem,
} from './menuFile';

export interface OrderLine {
  id: string;
  itemId: string;
  quantity: number;
  options: Record<string, string>;
  extras: string[];
  /** 'table' for shared dishes, or a guest id */
  guestId: string;
  /** What just changed, for a short highlight: 'added', 'quantity', an option group id, or `extra:<id>` */
  flash?: string[];
}

export interface Guest {
  id: string;
  label: string;
  kind: 'adult' | 'kid';
  rules: string[];
  avoid: string[];
}

export type Stage = 'ordering' | 'sent';

export interface TableState {
  order: OrderLine[];
  guests: Guest[];
  /** Guest new dishes go to: 'table' or a guest id */
  activeGuestId: string;
  /** Dietary rules and allergens the menu is filtered by */
  rules: string[];
  avoid: string[];
  inspectedItemId: string | null;
  focusLineId: string | null;
  stage: Stage;
}

export const SHARED_TABLE = 'table';

export function emptyTable(): TableState {
  return {
    order: [],
    guests: [],
    activeGuestId: SHARED_TABLE,
    rules: [],
    avoid: [],
    inspectedItemId: null,
    focusLineId: null,
    stage: 'ordering',
  };
}

export interface ItemRequest {
  itemId: string;
  quantity: number;
  options: Record<string, string>;
  addExtras: string[];
  removeExtras: string[];
  /** Guest ids to give one each; empty means the active guest */
  guestIds: string[];
}

export interface Intent {
  add: ItemRequest[];
  /** Changes to the line being talked about */
  update: { options: Record<string, string>; addExtras: string[]; removeExtras: string[] } | null;
  remove: string[];
  clear: boolean;
  finish: boolean;
  inspect: string | null;
  /** Answer to "add it?" after a dish was inspected */
  confirmInspected: boolean;
  dismissInspected: boolean;
  addRules: string[];
  removeRules: string[];
  addAvoid: string[];
  removeAvoid: string[];
  party: { adults: number; kids: number; restricted: string[] } | null;
  activeGuestId: string | null;
}

export function emptyIntent(): Intent {
  return {
    add: [],
    update: null,
    remove: [],
    clear: false,
    finish: false,
    inspect: null,
    confirmInspected: false,
    dismissInspected: false,
    addRules: [],
    removeRules: [],
    addAvoid: [],
    removeAvoid: [],
    party: null,
    activeGuestId: null,
  };
}

export function isEmptyIntent(intent: Intent): boolean {
  return JSON.stringify(intent) === JSON.stringify(emptyIntent());
}

export function linePrice(menu: MenuFile, line: OrderLine): number {
  const item = itemById(menu, line.itemId);
  let unit = item.price;
  for (const [groupId, defaultChoice] of Object.entries(item.options ?? {})) {
    const group = groupById(menu, groupId);
    const price = (id: string) => group?.choices.find((c) => c.id === id)?.price ?? 0;
    unit += price(line.options[groupId] ?? defaultChoice) - price(defaultChoice);
  }
  for (const extra of line.extras) {
    if ((item.defaultExtras ?? []).includes(extra)) continue;
    unit += menu.extras?.find((e) => e.id === extra)?.price ?? 0;
  }
  return Math.max(0, unit) * line.quantity;
}

export function orderTotal(menu: MenuFile, order: OrderLine[]): number {
  return order.reduce((sum, line) => sum + linePrice(menu, line), 0);
}

export function linePhoto(menu: MenuFile, line: Pick<OrderLine, 'itemId' | 'options' | 'extras'>): string {
  const item = itemById(menu, line.itemId);
  const variant = item.photoVariants?.find(
    (v) =>
      Object.entries(v.options ?? {}).every(([g, c]) => line.options[g] === c) &&
      (v.with ?? []).every((e) => line.extras.includes(e)) &&
      (v.without ?? []).every((e) => !line.extras.includes(e)),
  );
  return variant?.photo ?? item.photo;
}

/** Short description of how a line differs from the dish as listed */
export function lineChanges(menu: MenuFile, line: OrderLine): string[] {
  const item = itemById(menu, line.itemId);
  const changes: string[] = [];
  for (const [groupId, defaultChoice] of Object.entries(item.options ?? {})) {
    const chosen = line.options[groupId] ?? defaultChoice;
    if (chosen !== defaultChoice) changes.push(choiceLabel(menu, groupId, chosen));
  }
  for (const extra of item.defaultExtras ?? []) {
    if (!line.extras.includes(extra)) changes.push(`No ${extraLabel(menu, extra)}`);
  }
  for (const extra of line.extras) {
    if (!(item.defaultExtras ?? []).includes(extra)) changes.push(`+ ${extraLabel(menu, extra)}`);
  }
  return changes;
}

function sameConfig(a: OrderLine, b: OrderLine): boolean {
  return (
    a.itemId === b.itemId &&
    a.guestId === b.guestId &&
    JSON.stringify(Object.entries(a.options).sort()) === JSON.stringify(Object.entries(b.options).sort()) &&
    JSON.stringify([...a.extras].sort()) === JSON.stringify([...b.extras].sort())
  );
}

let lineCounter = 0;

function newLine(menu: MenuFile, request: ItemRequest, guestId: string, quantity: number): OrderLine {
  const item = itemById(menu, request.itemId);
  const options = { ...(item.options ?? {}) };
  for (const [groupId, choiceId] of Object.entries(request.options)) {
    if (groupId in options) options[groupId] = choiceId;
  }
  const offered = new Set([...(item.extras ?? []), ...(item.defaultExtras ?? [])]);
  const extras = new Set(item.defaultExtras ?? []);
  for (const extra of request.removeExtras) extras.delete(extra);
  for (const extra of request.addExtras) if (offered.has(extra)) extras.add(extra);
  lineCounter += 1;
  return {
    id: `${item.id}-${Date.now().toString(36)}-${lineCounter}`,
    itemId: item.id,
    quantity,
    options,
    extras: [...extras],
    guestId,
    flash: ['added'],
  };
}

function itemName(menu: MenuFile, id: string): string {
  return itemById(menu, id).name;
}

function guestName(state: TableState, guestId: string): string {
  if (guestId === SHARED_TABLE) return 'the table';
  return state.guests.find((g) => g.id === guestId)?.label ?? guestId;
}

export function dishAnswer(menu: MenuFile, item: MenuItem): string {
  const ingredients = item.ingredients?.length ? `${item.name} has ${item.ingredients.slice(0, 6).join(', ')}.` : '';
  const allergens = item.allergens?.length
    ? ` It contains ${item.allergens.map((a) => tagLabel(menu.allergens, a).toLowerCase()).join(' and ')}.`
    : item.ingredients?.length
      ? ' No listed allergens.'
      : '';
  const ask = ' Would you like to add it?';
  return `${ingredients || `${item.name}: ${item.description}`}${allergens}${ask}`.trim();
}

function buildParty(adults: number, kids: number, restricted: string[]): Guest[] {
  const guests: Guest[] = [];
  for (let i = 1; i <= adults; i++) {
    const rules = i === 1 ? restricted : [];
    guests.push({ id: `adult_${i}`, label: `Adult ${i}`, kind: 'adult', rules, avoid: [] });
  }
  for (let i = 1; i <= kids; i++) guests.push({ id: `kid_${i}`, label: `Kid ${i}`, kind: 'kid', rules: [], avoid: [] });
  return guests;
}

export interface Applied {
  state: TableState;
  changed: boolean;
  reply: string | null;
  summary: string | null;
}

/** Applies what the guest asked for to the table, and says what happened */
export function applyIntent(menu: MenuFile, previous: TableState, intent: Intent): Applied {
  const state: TableState = {
    ...previous,
    order: previous.order.map((line) => ({ ...line, flash: undefined })),
    guests: previous.guests.map((g) => ({ ...g })),
    rules: [...previous.rules],
    avoid: [...previous.avoid],
  };
  const said: string[] = [];

  if (intent.clear) {
    state.order = [];
    state.focusLineId = null;
    state.inspectedItemId = null;
    state.stage = 'ordering';
    said.push('No problem, we can start fresh.');
  }

  if (intent.party) {
    state.guests = buildParty(intent.party.adults, intent.party.kids, intent.party.restricted);
    const restricted = intent.party.restricted.map((r) => tagLabel(menu.dietaryRules, r));
    said.push(
      `Table for ${intent.party.adults} ${intent.party.adults === 1 ? 'adult' : 'adults'}${
        intent.party.kids ? ` and ${intent.party.kids} ${intent.party.kids === 1 ? 'kid' : 'kids'}` : ''
      }${restricted.length ? `, one guest ${restricted.join(' and ').toLowerCase()}` : ''}.`,
    );
  }
  if (intent.activeGuestId && (intent.activeGuestId === SHARED_TABLE || state.guests.some((g) => g.id === intent.activeGuestId))) {
    state.activeGuestId = intent.activeGuestId;
  }

  const ruleChanges = [...intent.addRules, ...intent.removeRules, ...intent.addAvoid, ...intent.removeAvoid].length > 0;
  state.rules = [...new Set([...state.rules.filter((r) => !intent.removeRules.includes(r)), ...intent.addRules])];
  state.avoid = [...new Set([...state.avoid.filter((a) => !intent.removeAvoid.includes(a)), ...intent.addAvoid])];
  if (ruleChanges) {
    const labels = [
      ...state.rules.map((r) => tagLabel(menu.dietaryRules, r)),
      ...state.avoid.map((a) => `no ${tagLabel(menu.allergens, a).toLowerCase()}`),
    ];
    said.push(labels.length ? `Showing only dishes that are ${labels.join(', ')}.` : 'Showing the full menu again.');
  }

  if (intent.inspect) {
    state.inspectedItemId = intent.inspect;
    said.push(dishAnswer(menu, itemById(menu, intent.inspect)));
  }

  const requests = [...intent.add];
  if (intent.confirmInspected && previous.inspectedItemId) {
    requests.push({ itemId: previous.inspectedItemId, quantity: 1, options: {}, addExtras: [], removeExtras: [], guestIds: [] });
  }
  if (intent.confirmInspected || intent.dismissInspected) state.inspectedItemId = null;

  const added: string[] = [];
  for (const request of requests) {
    const targets = request.guestIds.length > 0 ? request.guestIds : [state.activeGuestId];
    for (const guestId of targets) {
      const quantity = request.guestIds.length > 0 ? 1 : request.quantity;
      const line = newLine(menu, request, guestId, quantity);
      const item = itemById(menu, line.itemId);
      const guest = state.guests.find((g) => g.id === guestId);
      const reasons = exclusionReasons(
        menu,
        item,
        [...new Set([...state.rules, ...(guest?.rules ?? [])])],
        [...new Set([...state.avoid, ...(guest?.avoid ?? [])])],
      );
      if (reasons.length > 0) {
        said.push(`I left ${item.name} off${guest ? ` for ${guest.label}` : ''}: ${reasons.join(', ').toLowerCase()}.`);
        continue;
      }
      const same = state.order.find((existing) => sameConfig(existing, line));
      if (same) {
        same.quantity += quantity;
        same.flash = ['quantity'];
        state.focusLineId = same.id;
      } else {
        state.order.push(line);
        state.focusLineId = line.id;
      }
      const changes = lineChanges(menu, line);
      const forWhom = guestId !== SHARED_TABLE || state.guests.length > 0 ? ` for ${guestName(state, guestId)}` : '';
      added.push(`${quantity > 1 ? `${quantity} ` : ''}${item.name}${changes.length ? ` (${changes.join(', ')})` : ''}${forWhom}`);
    }
  }
  if (added.length) said.push(`Got it: ${added.join(', ')}.`);

  if (intent.update) {
    const target = state.order.find((l) => l.id === state.focusLineId) ?? state.order.at(-1);
    if (target) {
      const item = itemById(menu, target.itemId);
      const flash: string[] = [];
      for (const [groupId, choiceId] of Object.entries(intent.update.options)) {
        if (!(groupId in (item.options ?? {})) || target.options[groupId] === choiceId) continue;
        target.options = { ...target.options, [groupId]: choiceId };
        flash.push(groupId);
      }
      const offered = new Set([...(item.extras ?? []), ...(item.defaultExtras ?? [])]);
      const extras = new Set(target.extras);
      for (const extra of intent.update.removeExtras) if (extras.delete(extra)) flash.push(`extra:${extra}`);
      for (const extra of intent.update.addExtras) {
        if (offered.has(extra) && !extras.has(extra)) {
          extras.add(extra);
          flash.push(`extra:${extra}`);
        }
      }
      target.extras = [...extras];
      if (flash.length) {
        target.flash = flash;
        state.focusLineId = target.id;
        const changes = lineChanges(menu, target);
        said.push(`Updated your ${item.name}${changes.length ? `: ${changes.join(', ')}` : ''}.`);
      }
    }
  }

  for (const itemId of intent.remove) {
    const index = state.order.findLastIndex((l) => l.itemId === itemId);
    if (index < 0) continue;
    const line = state.order[index];
    if (line.quantity > 1) {
      line.quantity -= 1;
      line.flash = ['quantity'];
    } else {
      state.order.splice(index, 1);
    }
    said.push(`Removed one ${itemName(menu, itemId)}.`);
  }

  if (intent.finish && state.order.length > 0) {
    state.stage = 'sent';
    state.inspectedItemId = null;
    said.push('Perfect, your order is ready. Show it to your server and they will take it from here.');
  } else if (added.length && !intent.finish) {
    said.push('Anything else?');
  }

  const changed = JSON.stringify({ ...state, order: state.order.map(({ flash: _f, ...l }) => l) }) !==
    JSON.stringify({ ...previous, order: previous.order.map(({ flash: _f, ...l }) => l) });
  return { state, changed, reply: said.length ? said.join(' ') : null, summary: said[0] ?? null };
}
