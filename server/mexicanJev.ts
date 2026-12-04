import { TypeSafeClient, choice, noul } from '@typesafe-ai/sdk';
import {
  ALLERGEN_LABELS,
  DIETARY_RULE_LABELS,
  MEXICAN_MENU,
  MEXICAN_MENU_LIST,
  getDishExclusionReasons,
  isDishSafe,
  type AllergenId,
  type DietaryRuleId,
  type MeatDoneness,
  type MexicanDecideRequest,
  type MexicanDecideResponse,
  type MexicanDishId,
  type MexicanOrderItem,
  type MexicanSpice,
  type TableGuest,
} from '../shared/mexicanMenu.js';
import type { JevDecisionTrace } from '../shared/menu.js';

function makeOrderItem(
  dishId: MexicanDishId,
  opts: {
    spice?: MexicanSpice;
    doneness?: MeatDoneness;
    includePork?: boolean;
    assignedTo?: string;
  },
  now: number,
): MexicanOrderItem {
  const dish = MEXICAN_MENU[dishId];
  return {
    id: `${dishId}-${opts.assignedTo || 'shared'}-${now}-${Math.random().toString(36).slice(2, 5)}`,
    dishId,
    quantity: 1,
    spice: opts.spice ?? (dish.spice.toLowerCase() as MexicanSpice),
    doneness: dish.isMeat ? opts.doneness ?? 'medium' : undefined,
    includePork: dish.containsPork ? opts.includePork ?? true : undefined,
    assignedTo: opts.assignedTo ?? 'shared',
    justUpdated: now,
  };
}

function addDishToOrder(
  order: MexicanOrderItem[],
  dishId: MexicanDishId,
  opts: {
    spice?: MexicanSpice;
    doneness?: MeatDoneness;
    includePork?: boolean;
    assignedTo?: string;
  },
  now: number,
): MexicanOrderItem[] {
  const targetAssignee = opts.assignedTo ?? 'shared';
  const dish = MEXICAN_MENU[dishId];
  const next: MexicanOrderItem[] = order.map((o) => ({ ...o, justUpdated: undefined }));
  const existing = next.find((o) => o.dishId === dishId && o.assignedTo === targetAssignee);
  if (existing) {
    existing.quantity += 1;
    if (opts.spice) existing.spice = opts.spice;
    if (opts.doneness && dish.isMeat) existing.doneness = opts.doneness;
    if (opts.includePork !== undefined && dish.containsPork) existing.includePork = opts.includePork;
    existing.justUpdated = now;
  } else {
    next.push(makeOrderItem(dishId, { ...opts, assignedTo: targetAssignee }, now));
  }
  return next;
}

function parseSmallCount(word: string): number {
  const map: Record<string, number> = {
    '1': 1, one: 1, a: 1,
    '2': 2, two: 2,
    '3': 3, three: 3,
    '4': 4, four: 4,
    '5': 5, five: 5,
    '6': 6, six: 6,
  };
  return map[word.toLowerCase()] ?? 0;
}

function buildGuestsFromCounts(adults: number, kids: number, genericTotal = 0): TableGuest[] {
  const guests: TableGuest[] = [];
  if (genericTotal > 0 && adults === 0 && kids === 0) {
    for (let i = 1; i <= genericTotal; i++) {
      guests.push({
        id: `guest_${i}`,
        label: `Guest ${i}`,
        kind: 'adult',
        rules: [],
        avoidAllergens: [],
      });
    }
    return guests;
  }
  for (let i = 1; i <= adults; i++) {
    guests.push({
      id: `adult_${i}`,
      label: `Adult ${i}`,
      kind: 'adult',
      rules: [],
      avoidAllergens: [],
    });
  }
  for (let i = 1; i <= kids; i++) {
    guests.push({
      id: `kid_${i}`,
      label: kids === 1 ? 'Kid' : `Kid ${i}`,
      kind: 'kid',
      rules: [],
      avoidAllergens: [],
    });
  }
  return guests;
}

function buildDishAnswer(
  dishId: MexicanDishId,
  avoidAllergens: AllergenId[],
  dietaryRules: DietaryRuleId[],
): string {
  const dish = MEXICAN_MENU[dishId];
  const flags: string[] = [];
  if (dish.allergens.length > 0) {
    flags.push(`Allergens: ${dish.allergens.map((a) => ALLERGEN_LABELS[a]).join(', ')}`);
  } else {
    flags.push('Top-allergen free');
  }
  if (dish.containsPork) flags.push('Contains Pork');
  if (dish.containsAlcohol) flags.push('Contains Alcohol (Dark Rum)');
  if (!dish.isKosher) flags.push('Not Kosher');

  const reasons = getDishExclusionReasons(dish, avoidAllergens, dietaryRules);
  const verdict =
    avoidAllergens.length > 0 || dietaryRules.length > 0
      ? reasons.length === 0
        ? ' ✓ Safe for your filters.'
        : ` ⚠ Excluded: ${reasons.join(', ')}.`
      : '';

  return `${dish.name} — ${flags.join(' · ')}.${verdict}`;
}

function buildFilterBanner(avoidAllergens: AllergenId[], dietaryRules: DietaryRuleId[]): string {
  const safeCount = MEXICAN_MENU_LIST.filter((d) => isDishSafe(d, avoidAllergens, dietaryRules)).length;
  const labels = [
    ...dietaryRules.map((r) => DIETARY_RULE_LABELS[r]),
    ...avoidAllergens.map((a) => `${ALLERGEN_LABELS[a]}-Free`),
  ];
  return `Filtered for ${labels.join(' · ')} — ${safeCount} of ${MEXICAN_MENU_LIST.length} dishes match your requirements.`;
}

function guestLabel(guests: TableGuest[], id: string): string {
  if (id === 'shared') return 'Shared Table';
  return guests.find((g) => g.id === id)?.label ?? id;
}

export async function decideMexicanWithJev(
  req: MexicanDecideRequest,
  apiKey: string,
): Promise<MexicanDecideResponse> {
  const start = performance.now();
  const client = new TypeSafeClient({ apiKey });

  // Fast deterministic party/guest extraction helper runs alongside Jev so exact counts & multi-guest clauses never drop
  const localPreview = decideMexicanLocally(req);

  const guestCriteria: Record<string, string> = {
    shared: 'Shared for the whole table (appetizers, desserts to share, or unspecified)',
  };
  for (const g of req.guests ?? []) {
    guestCriteria[g.id] = `${g.label} (${g.kind}${g.rules.length ? `, ${g.rules.join('/')}` : ''})`;
  }

  const result = await client.systemOne({
    state: {
      note: 'Mexican restaurant voice ordering with party guests (adults & kids), per-guest dietary rules (halal, kosher, no pork, no alcohol, allergies), shared table items, spice & doneness.',
      latestSpeech: req.delta,
      recentTranscript: req.transcript.slice(-260),
      guests: (req.guests ?? []).map((g) => ({
        id: g.id,
        label: g.label,
        kind: g.kind,
        rules: g.rules,
      })),
      currentOrder: req.order.map((o) => ({
        dishId: o.dishId,
        quantity: o.quantity,
        assignedTo: o.assignedTo,
      })),
      activeAllergens: req.avoidAllergens,
      activeDietaryRules: req.dietaryRules,
    },
    questions: {
      is_actionable: noul(
        'Does latestSpeech set up party size, ask about ingredients/allergies, set dietary rules, add/remove dishes, or finish the order?',
      ),
      action: choice('Primary customer intent in latestSpeech:', {
        setup_party: 'Describing the group / party size (e.g. 3 adults and 1 kid, one adult does not eat pork)',
        inspect_dish: 'Asking about ingredients, allergens, or details of a specific dish',
        filter_dietary: 'Stating a table-wide allergy or religious/dietary rule (halal, kosher, no alcohol, no pork, nut-free, dairy-free)',
        clear_filters: 'Clearing filters to show all dishes',
        add_item: 'Ordering / adding one or more dishes for specific guests or to share',
        remove_item: 'Removing a dish from the order',
        finish_order: 'Customer says they are done / finished ordering',
        clear_order: 'Clearing the entire order',
        none: 'No actionable intent',
      }),
      target_dish: choice('Which dish is primarily being inspected or removed?', {
        guacamole: 'Tableside Guacamole',
        elote: 'Elote Street Corn',
        birria_tacos: 'Birria Quesa-Tacos',
        mole_poblano: 'Chicken Mole Poblano',
        churros: 'Churros con Cajeta',
        tres_leches: 'Rum Tres Leches Cake',
        unspecified: 'None specifically',
      }),
      assigned_to: choice('Who is this dish for?', guestCriteria),
      spice: choice('Did customer specify spice level?', {
        unchanged: 'Not mentioned',
        mild: 'Mild / not spicy',
        medium: 'Medium spice',
        spicy: 'Spicy / hot',
      }),
      doneness: choice('Did customer specify meat doneness?', {
        unchanged: 'Not mentioned',
        medium_rare: 'Medium rare',
        medium: 'Medium',
        well_done: 'Well done',
      }),
      is_finishing: noul('Did customer say they are done / finished ordering?'),
    },
  });

  const latencyMs = Math.round(performance.now() - start);
  const a = result.answers;

  const trace: JevDecisionTrace = {
    action: a.action.choice,
    actionConfidence: a.action.confidence,
    isActionableProb: a.is_actionable.noul,
    menuItem: a.target_dish.choice !== 'unspecified' ? a.target_dish.choice : undefined,
    menuConfidence: a.target_dish.confidence,
    targetSlot: a.assigned_to.choice,
    changes: localPreview.trace.changes,
  };

  // Merge Jev's calibrated intent classification with structured multi-guest / multi-clause resolution
  if (a.is_actionable.noul >= 0.55) {
    if (localPreview.changed) {
      return {
        ...localPreview,
        orderFinished:
          localPreview.orderFinished ||
          ((a.action.choice === 'finish_order' || a.is_finishing.noul >= 0.65) &&
            localPreview.order.length > 0),
        latencyMs,
        mode: 'jev',
        model: result.model || 'jev-latest',
        estimatedCostUsd: 0.0015,
        trace,
      };
    }

    if (
      a.action.choice === 'inspect_dish' &&
      a.target_dish.choice !== 'unspecified' &&
      a.target_dish.confidence >= 0.55
    ) {
      const dishId = a.target_dish.choice as MexicanDishId;
      return {
        order: req.order,
        guests: req.guests ?? [],
        activeGuestId: req.activeGuestId || 'shared',
        inspectedDishId: dishId,
        avoidAllergens: req.avoidAllergens,
        dietaryRules: req.dietaryRules,
        orderFinished: false,
        answerBanner: buildDishAnswer(dishId, req.avoidAllergens, req.dietaryRules),
        changed: true,
        consumedLength: req.delta.length,
        latencyMs,
        mode: 'jev',
        model: result.model || 'jev-latest',
        estimatedCostUsd: 0.0015,
        trace,
        summary: `Inspecting ${MEXICAN_MENU[dishId].name}`,
      };
    }
  }

  return {
    order: req.order,
    guests: req.guests ?? [],
    activeGuestId: req.activeGuestId || 'shared',
    inspectedDishId: req.inspectedDishId,
    avoidAllergens: req.avoidAllergens,
    dietaryRules: req.dietaryRules,
    orderFinished: false,
    answerBanner: null,
    changed: false,
    consumedLength: 0,
    latencyMs,
    mode: 'jev',
    model: result.model || 'jev-latest',
    estimatedCostUsd: 0.0015,
    trace,
  };
}

export function decideMexicanLocally(req: MexicanDecideRequest): MexicanDecideResponse {
  const start = performance.now();
  const text = req.delta.toLowerCase().trim();

  let nextOrder: MexicanOrderItem[] = req.order.map((o) => ({ ...o, justUpdated: undefined }));
  let nextGuests: TableGuest[] = (req.guests ?? []).map((g) => ({
    ...g,
    rules: [...g.rules],
    avoidAllergens: [...g.avoidAllergens],
  }));
  let nextActiveGuest: string = req.activeGuestId || 'shared';
  let nextInspected: MexicanDishId | null = req.inspectedDishId;
  const allergenSet = new Set<AllergenId>(req.avoidAllergens);
  const ruleSet = new Set<DietaryRuleId>(req.dietaryRules);
  let orderFinished = false;
  let answerBanner: string | null = null;
  let changed = false;
  let summary: string | undefined;

  const trace: JevDecisionTrace = {
    action: 'none',
    actionConfidence: 0.35,
    isActionableProb: 0.2,
    changes: [],
  };

  if (!text || text.length < 2) {
    return buildMexLocal(
      nextOrder,
      nextGuests,
      nextActiveGuest,
      nextInspected,
      Array.from(allergenSet),
      Array.from(ruleSet),
      false,
      null,
      false,
      0,
      start,
      trace,
    );
  }

  const now = Date.now();

  // 0. If the Visual Ingredient Spotlight is open, handle voice "Yes, add it" or "No, skip"
  if (req.inspectedDishId) {
    if (/^(?:yes|yeah|yep|sure|okay|ok|add\s*it|sounds\s*good|i'?ll\s*take\s*it|take\s*it)\b/.test(text)) {
      const dishId = req.inspectedDishId;
      const activeGuestObj = nextGuests.find((g) => g.id === nextActiveGuest);
      const guestNoPork = Boolean(
        activeGuestObj?.rules.includes('no_pork') ||
          activeGuestObj?.rules.includes('halal') ||
          activeGuestObj?.rules.includes('kosher'),
      );
      nextOrder = addDishToOrder(
        nextOrder,
        dishId,
        {
          assignedTo: nextActiveGuest,
          includePork: guestNoPork ? false : undefined,
        },
        now,
      );
      nextInspected = null;
      answerBanner = `Added ${MEXICAN_MENU[dishId].name} for ${guestLabel(nextGuests, nextActiveGuest)}.`;
      trace.action = 'add_item';
      trace.actionConfidence = 0.96;
      trace.isActionableProb = 0.97;
      return buildMexLocal(
        nextOrder,
        nextGuests,
        nextActiveGuest,
        null,
        Array.from(allergenSet),
        Array.from(ruleSet),
        false,
        answerBanner,
        true,
        req.delta.length,
        start,
        trace,
        `Added ${MEXICAN_MENU[dishId].shortName}`,
      );
    }
    if (/^(?:no|nope|skip|skip\s*it|pass|close|cancel|back|never\s*mind)\b/.test(text)) {
      const skipped = MEXICAN_MENU[req.inspectedDishId].name;
      nextInspected = null;
      answerBanner = `Skipped ${skipped}. Back to the menu.`;
      trace.action = 'clear_filters';
      trace.actionConfidence = 0.95;
      trace.isActionableProb = 0.96;
      return buildMexLocal(
        nextOrder,
        nextGuests,
        nextActiveGuest,
        null,
        Array.from(allergenSet),
        Array.from(ruleSet),
        false,
        answerBanner,
        true,
        req.delta.length,
        start,
        trace,
        `Skipped ${skipped}`,
      );
    }
  }

  // 1. Party / Table setup ("we're 4, one of us only eats kosher" OR "we're three adults and one kid...")
  const isPartySetup =
    /(we'?re|we\s+are|table\s+(?:of|for)|party\s+of|group\s+of)/.test(text) ||
    (nextGuests.length === 0 && !/(for\s+the\s+other)/.test(text));
  const adultMatch = isPartySetup ? text.match(/\b(\d|one|two|three|four|five|six)\s+adults?\b/) : null;
  const kidMatch = isPartySetup ? text.match(/\b(\d|one|two|three|four|five|six)\s+(?:kids?|child|children)\b/) : null;
  const genericPartyMatch =
    isPartySetup && !adultMatch && !kidMatch
      ? text.match(/(?:we'?re|we\s+are|table\s+(?:of|for)|party\s+of|group\s+of)\s+(\d|one|two|three|four|five|six)\b/)
      : null;

  if (adultMatch || kidMatch || genericPartyMatch) {
    const adults = adultMatch ? parseSmallCount(adultMatch[1]) : 0;
    const kids = kidMatch ? parseSmallCount(kidMatch[1]) : 0;
    const genericTotal = genericPartyMatch ? parseSmallCount(genericPartyMatch[1]) : 0;
    nextGuests = buildGuestsFromCounts(adults, kids, genericTotal);

    // Check per-guest restrictions ("one of us only eats kosher", "one adult doesn't eat pork", etc.)
    const onePersonRule = /(?:one\s+(?:adult|person|of\s*us)|guest\s*1|adult\s*1)/.test(text);
    const firstGuest = nextGuests.find((g) => g.kind === 'adult') ?? nextGuests[0];
    if (onePersonRule && firstGuest) {
      if (/(kosher|koshr)/.test(text)) {
        firstGuest.rules.push('kosher');
        trace.changes.push({ field: `guest.${firstGuest.id}`, value: 'kosher', confidence: 0.96 });
      }
      if (/(halal)/.test(text)) {
        firstGuest.rules.push('halal');
        trace.changes.push({ field: `guest.${firstGuest.id}`, value: 'halal', confidence: 0.96 });
      }
      if (/(no\s*pork|doesn'?t\s*eat\s*pork|does\s*not\s*eat\s*pork|without\s*pork)/.test(text)) {
        firstGuest.rules.push('no_pork');
        trace.changes.push({ field: `guest.${firstGuest.id}`, value: 'no_pork', confidence: 0.96 });
      }
      if (/(no\s*alcohol|doesn'?t\s*drink\s*alcohol)/.test(text)) {
        firstGuest.rules.push('no_alcohol');
        trace.changes.push({ field: `guest.${firstGuest.id}`, value: 'no_alcohol', confidence: 0.95 });
      }
      if (/(allergic\s*to\s*nuts|nut\s*allergy|no\s*nuts)/.test(text)) {
        firstGuest.avoidAllergens.push('nuts');
        trace.changes.push({ field: `guest.${firstGuest.id}`, value: 'no_nuts', confidence: 0.95 });
      }

      // Auto-focus the guest with dietary restrictions first so the menu filters cleanly for them!
      if (firstGuest.rules.length > 0 || firstGuest.avoidAllergens.length > 0) {
        nextActiveGuest = firstGuest.id;
        ruleSet.clear();
        allergenSet.clear();
        firstGuest.rules.forEach((r) => ruleSet.add(r));
        firstGuest.avoidAllergens.forEach((a) => allergenSet.add(a));
      }
    }

    changed = true;
    const summaryParts = nextGuests.map((g) =>
      g.rules.length ? `${g.label} (${g.rules.map((r) => DIETARY_RULE_LABELS[r]).join(', ')})` : g.label,
    );
    const activeNote =
      nextActiveGuest !== 'shared'
        ? ` Now ordering for ${guestLabel(nextGuests, nextActiveGuest)} (menu filtered). Say “now for the rest” when ready for everyone else.`
        : '';
    answerBanner = `Table ready for ${nextGuests.length} guests: ${summaryParts.join(' · ')}.${activeNote}`;
    summary = `Set up table (${nextGuests.length} guests)`;
    trace.action = 'setup_party';
    trace.actionConfidence = 0.96;
    trace.isActionableProb = 0.97;
    return buildMexLocal(
      nextOrder,
      nextGuests,
      nextActiveGuest,
      nextInspected,
      Array.from(allergenSet),
      Array.from(ruleSet),
      false,
      answerBanner,
      true,
      req.delta.length,
      start,
      trace,
      summary,
    );
  }

  // 1b. Switching active guest / finishing the restricted guest and unlocking full menu for the rest!
  const switchToRest =
    /(now\s*(?:for\s*)?(?:the\s*)?(?:rest|others?|everyone|ones?\s*who\s*eat\s*everything)|done\s*with\s*(?:the\s*)?(?:kosher|halal|first|kid)|next\s*(?:guest|person)|for\s*the\s*ones?\s*who\s*eat\s*everything|eat\s*everything)/.test(
      text,
    );
  if (switchToRest && nextGuests.length > 0) {
    const unrestricted = nextGuests.find((g) => g.rules.length === 0 && g.avoidAllergens.length === 0);
    nextActiveGuest = unrestricted ? unrestricted.id : 'shared';
    ruleSet.clear();
    allergenSet.clear();
    answerBanner = `Switched to ${guestLabel(nextGuests, nextActiveGuest)} — full menu unlocked (all dishes available).`;
    trace.action = 'clear_filters';
    trace.actionConfidence = 0.96;
    trace.isActionableProb = 0.97;
    return buildMexLocal(
      nextOrder,
      nextGuests,
      nextActiveGuest,
      null,
      [],
      [],
      false,
      answerBanner,
      true,
      req.delta.length,
      start,
      trace,
      `Ordering for ${guestLabel(nextGuests, nextActiveGuest)}`,
    );
  }

  const switchToKosherOrHalalGuest =
    /(?:order\s*for|switch\s*to|for)\s*(?:the\s*)?(?:one\s*who\s*eats?\s*)?(kosher|koshr|halal)/.test(text);
  if (switchToKosherOrHalalGuest && nextGuests.length > 0 && !/(guacamole|elote|birria|mole|churros|tres\s*leches)/.test(text)) {
    const wantedRule: DietaryRuleId = /halal/.test(text) ? 'halal' : 'kosher';
    const matchGuest = nextGuests.find((g) => g.rules.includes(wantedRule)) ?? nextGuests[0];
    nextActiveGuest = matchGuest.id;
    ruleSet.clear();
    allergenSet.clear();
    matchGuest.rules.forEach((r) => ruleSet.add(r));
    if (!ruleSet.has(wantedRule)) ruleSet.add(wantedRule);
    answerBanner = `Now ordering for ${matchGuest.label} (${DIETARY_RULE_LABELS[wantedRule]} filter active).`;
    trace.action = 'filter_dietary';
    trace.actionConfidence = 0.96;
    trace.isActionableProb = 0.97;
    return buildMexLocal(
      nextOrder,
      nextGuests,
      nextActiveGuest,
      null,
      Array.from(allergenSet),
      Array.from(ruleSet),
      false,
      answerBanner,
      true,
      req.delta.length,
      start,
      trace,
      `Ordering for ${matchGuest.label}`,
    );
  }

  const dishPatterns: Array<{ id: MexicanDishId; re: RegExp }> = [
    { id: 'guacamole', re: /(guacamole|guac|غواكامولي|جواكامولي)/ },
    { id: 'elote', re: /(elote|street\s*corn|corn|إلوتي|ذرة)/ },
    { id: 'birria_tacos', re: /(birria|tacos?|بيريا|تاكوز|تاكو)/ },
    { id: 'mole_poblano', re: /(\bmole\b|\bpoblano\b|تشيكن\s*مولي|مولي)/ },
    { id: 'churros', re: /(churros?|cajeta|تشوروز)/ },
    { id: 'tres_leches', re: /(tres\s*leches|cake|تريس\s*ليتشيز|كيك)/ },
  ];

  if (/(clear\s*filter|show\s*all|reset\s*filter)/.test(text)) {
    return buildMexLocal(
      nextOrder,
      nextGuests,
      nextActiveGuest,
      nextInspected,
      [],
      [],
      false,
      'Showing all dishes on the menu.',
      true,
      req.delta.length,
      start,
      trace,
      'Cleared filters',
    );
  }

  const isQuestionAboutDish =
    /(what'?s\s*in|what\s*(?:are\s*the\s*)?ingredients|tell\s*me\s*about|does\s*it\s*have|are\s*they|contain|مكونات|هل\s*فيه)/.test(
      text,
    );

  // Table-wide dietary/allergen filters (only when NOT ordering for specific guests)
  const mentionsGuestAssignment =
    /(for\s*the\s*kid|for\s*the\s*adult|for\s*the\s*other|to\s*share|for\s*the\s*table|adult\s*[1-6]|kid\s*[1-6])/.test(
      text,
    );

  const isFilterIntent =
    !isQuestionAboutDish &&
    !mentionsGuestAssignment &&
    /(halal|kosher|allergic|allergy|cannot\s*eat|can'?t\s*eat|don'?t\s*(?:eat|drink)|hide|remove\s*anything|filter|avoid|no\s*(?:pork|alcohol|nuts|dairy|gluten|egg|sesame)|dairy\s*-?\s*free|nut\s*-?\s*free|gluten\s*-?\s*free|vegan|حلال|كوشير|حساسية|بدون|شيل\s*أي\s*شي)/.test(
      text,
    );

  if (isFilterIntent) {
    const rulePatterns: Array<[DietaryRuleId, RegExp]> = [
      ['halal', /(halal|حلال)/],
      ['kosher', /(kosher|كوشير)/],
      ['no_alcohol', /(no\s*alcohol|without\s*alcohol|don'?t\s*(?:eat|drink)\s*alcohol|alcohol\s*-?\s*free|بدون\s*كحول|كحول)/],
      ['no_pork', /(no\s*pork|without\s*pork|don'?t\s*eat\s*pork|بدون\s*خنزير|خنزير)/],
      ['vegan', /(vegan|نباتي)/],
    ];
    const allergenPatterns: Array<[AllergenId, RegExp]> = [
      ['nuts', /(nuts?|peanuts?|almonds?|مكسرات|فول\s*سوداني)/],
      ['dairy', /(dairy|milk|cheese|lactose|حليب|ألبان|جبن)/],
      ['gluten', /(gluten|wheat|جلوتين|قمح)/],
      ['egg', /(eggs?|بيض)/],
      ['sesame', /(sesame|سمسم)/],
    ];
    let addedFilter = false;
    for (const [id, re] of rulePatterns) {
      if (re.test(text)) {
        ruleSet.add(id);
        addedFilter = true;
        trace.changes.push({ field: `rule.${id}`, value: 'on', confidence: 0.96 });
      }
    }
    for (const [id, re] of allergenPatterns) {
      if (re.test(text)) {
        allergenSet.add(id);
        addedFilter = true;
        trace.changes.push({ field: `avoid.${id}`, value: 'on', confidence: 0.95 });
      }
    }
    if (addedFilter) {
      const avoids = Array.from(allergenSet);
      const rules = Array.from(ruleSet);
      nextOrder = nextOrder.filter((o) => isDishSafe(MEXICAN_MENU[o.dishId], avoids, rules));
      answerBanner = buildFilterBanner(avoids, rules);
      trace.action = 'filter_dietary';
      trace.actionConfidence = 0.96;
      trace.isActionableProb = 0.97;
      return buildMexLocal(
        nextOrder,
        nextGuests,
        nextActiveGuest,
        nextInspected,
        avoids,
        rules,
        false,
        answerBanner,
        true,
        req.delta.length,
        start,
        trace,
        'Updated dietary filters',
      );
    }
  }

  // Inspect dish
  const allMatched = dishPatterns.filter((p) => p.re.test(text)).map((p) => p.id);
  if (isQuestionAboutDish && allMatched.length > 0) {
    const dishId = allMatched[0];
    nextInspected = dishId;
    answerBanner = buildDishAnswer(dishId, Array.from(allergenSet), Array.from(ruleSet));
    trace.action = 'inspect_dish';
    trace.actionConfidence = 0.96;
    trace.isActionableProb = 0.97;
    trace.menuItem = dishId;
    return buildMexLocal(
      nextOrder,
      nextGuests,
      nextActiveGuest,
      nextInspected,
      Array.from(allergenSet),
      Array.from(ruleSet),
      false,
      answerBanner,
      true,
      req.delta.length,
      start,
      trace,
      `Inspecting ${MEXICAN_MENU[dishId].name}`,
    );
  }

  // Split multi-guest sentences (e.g. "For the kid, mild Churros. And for the adult who does not eat pork, Chicken Mole well done and spicy.")
  const subClauses = text
    .split(/(?:\.\s+|\band\s+(?=for\s+))/)
    .map((s) => s.trim())
    .filter(Boolean);

  const addedLog: string[] = [];

  for (const sub of subClauses) {
    const subDishes = dishPatterns.filter((p) => p.re.test(sub)).map((p) => p.id);
    if (subDishes.length === 0) continue;

    // Determine target guest(s) for this sub-clause (defaults to activeGuestId!)
    let assignees: string[] = [nextActiveGuest];
    if (/(to\s*share|for\s*the\s*table|shared)/.test(sub)) {
      assignees = ['shared'];
    } else if (/(for\s*the\s*kid|for\s*kid|this\s*is\s*for\s*the\s*kid)/.test(sub)) {
      const kid = nextGuests.find((g) => g.kind === 'kid');
      assignees = [kid ? kid.id : 'kid_1'];
      if (!kid) nextGuests.push({ id: 'kid_1', label: 'Kid', kind: 'kid', rules: [], avoidAllergens: [] });
    } else if (/(other\s*(?:two|2|three|3)?\s*adults?|rest\s*of\s*the\s*adults?)/.test(sub)) {
      const others = nextGuests.filter((g) => g.kind === 'adult' && !g.rules.includes('no_pork'));
      assignees = others.length > 0 ? others.map((g) => g.id) : ['adult_2'];
    } else if (/(adult\s*who\s*does(?:n'?t|\s*not)\s*eat\s*pork|no[\s-]pork\s*adult|halal\s*adult)/.test(sub)) {
      const noPorkAdult = nextGuests.find(
        (g) => g.kind === 'adult' && (g.rules.includes('no_pork') || g.rules.includes('halal')),
      );
      assignees = [noPorkAdult ? noPorkAdult.id : 'adult_1'];
    } else if (/\badult\s*([1-6])\b/.test(sub)) {
      const num = sub.match(/\badult\s*([1-6])\b/)![1];
      assignees = [`adult_${num}`];
    }

    const spiceOpt: MexicanSpice | undefined = /(spicy|hot|حار)/.test(sub)
      ? 'spicy'
      : /(mild|not\s*spicy|بارد)/.test(sub)
        ? 'mild'
        : /(medium\s*spice|\bmedium\b)/.test(sub)
          ? 'medium'
          : assignees[0]?.startsWith('kid')
            ? 'mild'
            : undefined;

    const doneOpt: MeatDoneness | undefined = /(medium\s*-?\s*rare)/.test(sub)
      ? 'medium_rare'
      : /(well\s*-?\s*done)/.test(sub)
        ? 'well_done'
        : /(medium\s*cooked|\bmedium\b)/.test(sub)
          ? 'medium'
          : undefined;

    const porkOpt: boolean | undefined = /(no\s*pork|without\s*pork|beef\s*only)/.test(sub)
      ? false
      : /(with\s*pork)/.test(sub)
        ? true
        : undefined;

    for (const assignee of assignees) {
      const guestObj = nextGuests.find((g) => g.id === assignee);
      const guestNoPork =
        porkOpt !== undefined
          ? !porkOpt
          : Boolean(
              guestObj?.rules.includes('no_pork') ||
                guestObj?.rules.includes('halal') ||
                ruleSet.has('halal') ||
                ruleSet.has('no_pork'),
            );

      for (const dishId of subDishes) {
        nextOrder = addDishToOrder(
          nextOrder,
          dishId,
          {
            spice: spiceOpt,
            doneness: doneOpt,
            includePork: guestNoPork ? false : porkOpt,
            assignedTo: assignee,
          },
          now,
        );
        nextInspected = dishId;
        addedLog.push(`${MEXICAN_MENU[dishId].shortName} → ${guestLabel(nextGuests, assignee)}`);
        trace.changes.push({
          field: `add.${dishId}`,
          value: assignee,
          confidence: 0.95,
        });
      }
    }
  }

  if (addedLog.length > 0) {
    changed = true;
    summary = `Added ${addedLog.join(', ')}`;
    answerBanner = `Added ${addedLog.join(' · ')}.`;
    trace.action = 'add_item';
    trace.actionConfidence = 0.95;
    trace.isActionableProb = 0.97;
  }

  const isFinish = /(i'?m\s*done|i\s+am\s+done|listo|that'?s\s*all|خلاص|انتهيت)/.test(text);
  if (isFinish && nextOrder.length > 0) {
    orderFinished = true;
    changed = true;
    summary = 'Order confirmed!';
    trace.action = 'finish_order';
    trace.actionConfidence = 0.96;
    trace.isActionableProb = 0.97;
  }

  return buildMexLocal(
    nextOrder,
    nextGuests,
    nextActiveGuest,
    nextInspected,
    Array.from(allergenSet),
    Array.from(ruleSet),
    orderFinished,
    answerBanner,
    changed,
    req.delta.length,
    start,
    trace,
    summary,
  );
}

function buildMexLocal(
  order: MexicanOrderItem[],
  guests: TableGuest[],
  activeGuestId: string,
  inspectedDishId: MexicanDishId | null,
  avoidAllergens: AllergenId[],
  dietaryRules: DietaryRuleId[],
  orderFinished: boolean,
  answerBanner: string | null,
  changed: boolean,
  deltaLen: number,
  start: number,
  trace: JevDecisionTrace,
  summary?: string,
): MexicanDecideResponse {
  return {
    order,
    guests,
    activeGuestId,
    inspectedDishId,
    avoidAllergens,
    dietaryRules,
    orderFinished,
    answerBanner,
    changed,
    consumedLength: changed ? deltaLen : 0,
    latencyMs: Math.max(8, Math.round(performance.now() - start)),
    mode: 'local',
    model: 'local-calibrated-demo',
    estimatedCostUsd: 0,
    trace,
    summary,
  };
}
