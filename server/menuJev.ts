import { TypeSafeClient, choice, noul } from '@typesafe-ai/sdk';
import { itemById, type MenuFile } from '../shared/menuFile';
import { emptyIntent, SHARED_TABLE, type Intent, type TableState } from '../shared/order';

export interface JevTrace {
  action: string;
  actionConfidence: number;
  isActionableProb: number;
  items: string[];
  changes: Array<{ field: string; value: string; confidence: number }>;
}

const sure = 0.55;
const quantities: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5 };

function describeLine(menu: MenuFile, state: TableState, lineId: string): string {
  const line = state.order.find((l) => l.id === lineId);
  if (!line) return '';
  return `${line.quantity} × ${itemById(menu, line.itemId).name} ${JSON.stringify(line.options)} extras: ${line.extras.join(', ') || 'none'} for ${line.guestId}`;
}

/** Asks Jev multiple-choice questions built from this menu about the guest's latest words */
export async function understandWithJev(
  menu: MenuFile,
  state: TableState,
  speech: string,
  apiKey: string,
): Promise<{ intent: Intent; trace: JevTrace }> {
  const client = new TypeSafeClient({ apiKey });
  const itemQuestions = Object.fromEntries(
    menu.items.map((item) => [
      `i_${item.id}`,
      choice(`What does latestSpeech say about ${item.name}${item.aliases?.length ? ` (also called ${item.aliases.join(', ')})` : ''}?`, {
        add: `Orders ${item.name}`,
        remove: `Removes or cancels ${item.name}`,
        ask: `Asks what is in ${item.name}, its ingredients, or allergens`,
        none: `Does not mention ${item.name}`,
      }),
    ]),
  );
  const optionQuestions = Object.fromEntries(
    (menu.optionGroups ?? []).map((group) => [
      `o_${group.id}`,
      choice(`Did latestSpeech choose a ${group.label}?`, {
        unchanged: 'Not mentioned',
        ...Object.fromEntries(group.choices.map((c) => [c.id, [c.label, ...(c.aliases ?? [])].join(' / ')])),
      }),
    ]),
  );
  const extraQuestions = Object.fromEntries(
    (menu.extras ?? []).map((extra) => [
      `e_${extra.id}`,
      choice(`Did latestSpeech add or remove ${extra.label}?`, {
        unchanged: 'Not mentioned',
        add: `Add ${extra.label} / extra ${extra.label}`,
        remove: `No ${extra.label} / without ${extra.label}`,
      }),
    ]),
  );
  const ruleQuestions = Object.fromEntries(
    (menu.dietaryRules ?? []).map((rule) => [
      `r_${rule.id}`,
      choice(`Does latestSpeech say the guest needs dishes that are ${rule.label}?`, {
        unchanged: 'Not mentioned',
        require: `Only show ${rule.label} dishes`,
        drop: `No longer needs ${rule.label} dishes`,
      }),
    ]),
  );
  const allergenQuestions = Object.fromEntries(
    (menu.allergens ?? []).map((allergen) => [
      `a_${allergen.id}`,
      choice(`Does latestSpeech say the guest must avoid ${allergen.label}?`, {
        unchanged: 'Not mentioned',
        avoid: `Avoid ${allergen.label}`,
        allow: `${allergen.label} is fine again`,
      }),
    ]),
  );
  const guestChoices: Record<string, string> = {
    unspecified: 'No guest named',
    [SHARED_TABLE]: 'For the whole table to share',
    ...Object.fromEntries(
      state.guests.map((g) => [g.id, `${g.label}${g.rules.length ? ` (${g.rules.join(', ')})` : ''}`]),
    ),
  };
  if (state.guests.length > 1) guestChoices.other_adults = 'The other adults without dietary restrictions, one each';

  const result = await client.systemOne({
    state: {
      note: 'The guest may speak any language. Judge only latestSpeech; currentOrder and table are context.',
      latestSpeech: speech,
      currentOrder: state.order.map((l) => describeLine(menu, state, l.id)),
      lineBeingDiscussed: state.focusLineId ? describeLine(menu, state, state.focusLineId) : 'none',
      dishShownInSpotlight: state.inspectedItemId ? itemById(menu, state.inspectedItemId).name : 'none',
      table: state.guests.map((g) => g.label),
    },
    questions: {
      is_actionable: noul('Does latestSpeech ask for a clear change, question, or answer about the order or menu?'),
      action: choice('What is the guest mainly doing in latestSpeech?', {
        order: 'Ordering one or more dishes',
        modify: 'Changing options or extras on the dish being discussed',
        remove: 'Removing a dish',
        ask: 'Asking about ingredients or allergens',
        filter: 'Saying what they can or cannot eat',
        party: 'Saying how many adults and kids are at the table',
        yes: 'Saying yes to adding the dish in the spotlight',
        no: 'Saying no to the dish in the spotlight',
        finish: 'Saying they are done ordering',
        clear: 'Starting the order over',
        none: 'Nothing actionable yet',
      }),
      quantity: choice('How many of the ordered dish?', { one: '1 or unspecified', two: '2', three: '3', four: '4', five: '5' }),
      guest: choice('Who is the dish for?', guestChoices),
      adults: choice('If describing the table, how many adults?', { zero: 'Not said', ...countChoices() }),
      kids: choice('If describing the table, how many kids?', { zero: 'None or not said', ...countChoices() }),
      ...itemQuestions,
      ...optionQuestions,
      ...extraQuestions,
      ...ruleQuestions,
      ...allergenQuestions,
    },
  });

  const answers = result.answers as Record<string, { choice?: string; confidence?: number; noul?: number }>;
  const intent = emptyIntent();
  const action = answers.action;
  const trace: JevTrace = {
    action: action.choice ?? 'none',
    actionConfidence: action.confidence ?? 0,
    isActionableProb: answers.is_actionable.noul ?? 0,
    items: [],
    changes: [],
  };
  const confident = (answers.is_actionable.noul ?? 0) >= sure || (answers.action.confidence ?? 0) >= sure;
  if (!confident || trace.action === 'none') return { intent, trace };

  const picked = (key: string, skip: string) => {
    const answer = answers[key];
    return answer && answer.choice !== skip && (answer.confidence ?? 0) >= sure ? answer.choice : undefined;
  };
  const options: Record<string, string> = {};
  for (const group of menu.optionGroups ?? []) {
    const value = picked(`o_${group.id}`, 'unchanged');
    if (value) {
      options[group.id] = value;
      trace.changes.push({ field: group.id, value, confidence: answers[`o_${group.id}`].confidence ?? 0 });
    }
  }
  const addExtras: string[] = [];
  const removeExtras: string[] = [];
  for (const extra of menu.extras ?? []) {
    const value = picked(`e_${extra.id}`, 'unchanged');
    if (value === 'add') addExtras.push(extra.id);
    if (value === 'remove') removeExtras.push(extra.id);
  }
  for (const rule of menu.dietaryRules ?? []) {
    const value = picked(`r_${rule.id}`, 'unchanged');
    if (value === 'require') intent.addRules.push(rule.id);
    if (value === 'drop') intent.removeRules.push(rule.id);
  }
  for (const allergen of menu.allergens ?? []) {
    const value = picked(`a_${allergen.id}`, 'unchanged');
    if (value === 'avoid') intent.addAvoid.push(allergen.id);
    if (value === 'allow') intent.removeAvoid.push(allergen.id);
  }

  const guest = picked('guest', 'unspecified');
  const guestIds =
    guest === 'other_adults'
      ? state.guests.filter((g) => g.kind === 'adult' && !g.rules.length && !g.avoid.length).map((g) => g.id)
      : guest && guest !== state.activeGuestId
        ? [guest]
        : [];
  const quantity = quantities[picked('quantity', '') ?? 'one'] ?? 1;

  for (const item of menu.items) {
    const said = picked(`i_${item.id}`, 'none');
    if (!said) continue;
    trace.items.push(`${item.id}:${said}`);
    if (said === 'add') {
      intent.add.push({
        itemId: item.id,
        quantity,
        options,
        addExtras,
        removeExtras,
        guestIds: guestIds.length === 1 ? Array.from({ length: quantity }, () => guestIds[0]) : guestIds,
      });
    }
    if (said === 'remove') intent.remove.push(item.id);
    if (said === 'ask') intent.inspect = item.id;
  }

  if (trace.action === 'modify' && intent.add.length === 0) intent.update = { options, addExtras, removeExtras };
  if (trace.action === 'finish') intent.finish = true;
  if (trace.action === 'clear') intent.clear = true;
  if (trace.action === 'yes') intent.confirmInspected = true;
  if (trace.action === 'no') intent.dismissInspected = true;
  if (trace.action === 'party') {
    const count = (key: string) => quantities[picked(key, 'zero') ?? ''] ?? 0;
    intent.party = { adults: Math.max(1, count('adults')), kids: count('kids'), restricted: intent.addRules };
    intent.addRules = [];
  }
  if (trace.action !== 'filter' && trace.action !== 'party' && intent.add.length) {
    intent.addRules = [];
    intent.addAvoid = [];
  }
  return { intent, trace };
}

function countChoices(): Record<string, string> {
  return { one: '1', two: '2', three: '3', four: '4', five: '5' };
}
