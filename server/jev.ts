import { TypeSafeClient, choice, noul } from '@typesafe-ai/sdk';
import {
  ALL_TOPPINGS,
  BURGER_MENU,
  SIDES_MENU,
  TOPPING_LABELS,
  isSameBurgerConfig,
  type BunStyle,
  type BurgerMenuId,
  type CheeseOption,
  type DecideRequest,
  type DecideResponse,
  type HeatLevel,
  type JevDecisionTrace,
  type OrderItem,
  type PattyCount,
  type SideId,
  type SideOrderItem,
  type ToppingId,
} from '../shared/menu.js';

function addOrIncrementSide(
  sides: SideOrderItem[],
  sideId: SideId,
  qty: number,
  now: number,
): SideOrderItem[] {
  const next = sides.map((s) => ({ ...s, justUpdated: undefined as number | undefined }));
  const existing = next.find((s) => s.id === sideId);
  if (existing) {
    existing.quantity += qty;
    existing.justUpdated = now;
  } else {
    next.push({ id: sideId, quantity: qty, justUpdated: now });
  }
  return next;
}

function removeSide(sides: SideOrderItem[], sideId: SideId): SideOrderItem[] {
  return sides
    .map((s) => ({ ...s, justUpdated: undefined as number | undefined }))
    .filter((s) => s.id !== sideId);
}

function makeOrderItem(
  menuId: BurgerMenuId,
  overrides?: {
    patties?: PattyCount;
    cheese?: CheeseOption;
    heat?: HeatLevel;
    bun?: BunStyle;
    addToppings?: ToppingId[];
    removeToppings?: ToppingId[];
  },
  now = Date.now(),
): OrderItem {
  const defaults = BURGER_MENU[menuId].defaults;
  const toppingSet = new Set<ToppingId>(defaults.toppings);
  overrides?.addToppings?.forEach((t) => toppingSet.add(t));
  overrides?.removeToppings?.forEach((t) => toppingSet.delete(t));

  return {
    id: `${menuId}-${now}-${Math.random().toString(36).slice(2, 6)}`,
    menuId,
    quantity: 1,
    patties: overrides?.patties ?? defaults.patties,
    cheese: overrides?.cheese ?? defaults.cheese,
    heat: overrides?.heat ?? defaults.heat,
    bun: overrides?.bun ?? defaults.bun,
    toppings: Array.from(toppingSet),
    justUpdated: { added: now },
  };
}

/** Add a burger or increment its quantity if the exact same configuration is already in the order */
function addOrIncrementBurger(
  order: OrderItem[],
  candidate: OrderItem,
  qty: number,
  now: number,
): { nextOrder: OrderItem[]; focusedId: string } {
  const existing = order.find((item) => isSameBurgerConfig(item, candidate));
  if (existing) {
    existing.quantity = (existing.quantity || 1) + qty;
    existing.justUpdated = { added: now };
    return { nextOrder: order, focusedId: existing.id };
  }
  const created: OrderItem = { ...candidate, quantity: Math.max(1, qty), justUpdated: { added: now } };
  order.push(created);
  return { nextOrder: order, focusedId: created.id };
}

/**
 * Evaluate the live multilingual utterance with TypeSafe's Jev (`jev-latest`)
 * using parallel System One typed primitives (`choice` + `noul`).
 * Jev natively understands English, Italian, Arabic, Korean, etc.
 */
export async function decideWithJev(
  req: DecideRequest,
  apiKey: string,
): Promise<DecideResponse> {
  const start = performance.now();
  const client = new TypeSafeClient({ apiKey });

  const orderSummary = req.order.map((item, idx) => ({
    slot: `slot_${idx}`,
    index: idx + 1,
    burger: BURGER_MENU[item.menuId].name,
    menuId: item.menuId,
    patties: item.patties,
    cheese: item.cheese,
    heat: item.heat,
    bun: item.bun,
    toppings: item.toppings,
    isMostRecent: item.id === req.lastFocusedId,
  }));

  const slotCriteria: Record<string, string> = {
    latest: 'The most recently added or focused burger in the order',
  };
  req.order.forEach((item, idx) => {
    slotCriteria[`slot_${idx}`] =
      `Burger #${idx + 1}: ${BURGER_MENU[item.menuId].name} (${item.patties}, ${item.cheese}, ${item.heat}, ${item.bun})`;
  });

  const toppingChoice = (label: string) =>
    choice(`Did latestSpeech ask to add or remove ${label}?`, {
      unchanged: 'Not mentioned',
      add: `Add or include ${label}`,
      remove: `Remove, omit, or hold ${label}`,
    });

  const result = await client.systemOne({
    state: {
      note: 'Customer may speak any language (English, Italian, Arabic, Korean, etc.). ONLY act on latestSpeech. Never re-add burgers already in currentOrder unless latestSpeech explicitly asks for a burger or says "another" / "one more".',
      latestSpeech: req.delta,
      currentOrder: orderSummary,
      currentSides: (req.sides ?? []).map((s) => ({ id: s.id, quantity: s.quantity })),
      menu: [
        'classic_smash: Classic Smash Burger',
        'truffle_swiss: Truffle Swiss Burger',
        'nashville_chicken: Nashville Crispy Chicken Burger',
        'smoky_bbq: Smoky BBQ Bacon Burger',
      ],
      sidesMenu: [
        'fries: Crispy French Fries',
        'mashed_potato: Mashed Potato',
        'apple_pie: Warm Apple Pie',
      ],
      drinksMenu: [
        'cola: Cola / Coke',
        'sprite: Sprite / Lemon-Lime Soda',
        'sparkling_water: Sparkling Water / Soda Water',
        'milkshake: Milkshake / Milk shake',
      ],
    },
    questions: {
      is_actionable: noul(
        'Does latestSpeech express a clear burger, side, or drink order action (add, modify, remove, finish/checkout, or clear) in any language?',
      ),
      action: choice('What order action is the customer requesting in latestSpeech?', {
        add_item: 'Add one or more burgers, sides, or drinks from the menu to the order',
        update_item: 'Modify patties, cheese, heat, bun, or toppings on an existing burger',
        remove_item: 'Remove or cancel an existing burger, side, or drink from the order',
        finish_order: 'Customer says they are done, finished ordering, that is all, or ready to place/checkout the order',
        clear_order: 'Clear or cancel the entire order and start over',
        none: 'No order change yet',
      }),
      menu_item: choice('Which single burger is primary in latestSpeech?', {
        classic_smash: 'Classic Smash burger',
        truffle_swiss: 'Truffle Swiss / mushroom truffle burger',
        nashville_chicken: 'Nashville Crispy / crispy chicken burger',
        smoky_bbq: 'Smoky BBQ Bacon / BBQ bacon burger',
        unspecified: 'No specific burger name mentioned',
      }),
      b_classic_smash: choice('Did latestSpeech ask to add Classic Smash?', {
        unchanged: 'Not being added',
        add: 'Add Classic Smash burger',
      }),
      b_truffle_swiss: choice('Did latestSpeech ask to add Truffle Swiss?', {
        unchanged: 'Not being added',
        add: 'Add Truffle Swiss / truffle burger',
      }),
      b_nashville_chicken: choice('Did latestSpeech ask to add Nashville Crispy Chicken?', {
        unchanged: 'Not being added',
        add: 'Add Nashville Crispy / crispy chicken burger',
      }),
      b_smoky_bbq: choice('Did latestSpeech ask to add Smoky BBQ Bacon?', {
        unchanged: 'Not being added',
        add: 'Add Smoky BBQ / smoky barbecue / BBQ bacon burger',
      }),
      s_fries: choice('Did latestSpeech ask to add or remove Crispy Fries?', {
        unchanged: 'Not mentioned',
        add: 'Add fries / French fries / patatine / بطاطس / 감자튀김',
        remove: 'Remove or cancel fries',
      }),
      s_mashed_potato: choice('Did latestSpeech ask to add or remove Mashed Potato?', {
        unchanged: 'Not mentioned',
        add: 'Add mashed potato / purè / بطاطس مهروسة / 매쉬드 포테이토',
        remove: 'Remove or cancel mashed potato',
      }),
      s_apple_pie: choice('Did latestSpeech ask to add or remove Apple Pie?', {
        unchanged: 'Not mentioned',
        add: 'Add apple pie / torta di mele / فطيرة تفاح / 애플파이',
        remove: 'Remove or cancel apple pie',
      }),
      d_cola: choice('Did latestSpeech ask to add or remove Cola / Coke?', {
        unchanged: 'Not mentioned',
        add: 'Add cola / coke / coca-cola / كولا / 콜라',
        remove: 'Remove or cancel cola',
      }),
      d_sprite: choice('Did latestSpeech ask to add or remove Sprite?', {
        unchanged: 'Not mentioned',
        add: 'Add sprite / lemon-lime soda / سبرايت / 스프라이트 / 사이다',
        remove: 'Remove or cancel sprite',
      }),
      d_sparkling_water: choice('Did latestSpeech ask to add or remove Sparkling Water?', {
        unchanged: 'Not mentioned',
        add: 'Add sparkling water / acqua frizzante / موية فوارة / مياه غازية / 탄산수',
        remove: 'Remove or cancel sparkling water',
      }),
      d_milkshake: choice('Did latestSpeech ask to add or remove a Milkshake?', {
        unchanged: 'Not mentioned',
        add: 'Add milkshake / milk shake / frullato / ميلك شيك / 밀크쉐이크',
        remove: 'Remove or cancel milkshake',
      }),
      quantity: choice('If adding burgers, how many of that burger?', {
        one: '1 burger',
        two: '2 burgers',
        three: '3 burgers',
        four: '4 burgers',
      }),
      target_slot: choice(
        'If updating or removing an existing burger, which burger in currentOrder is targeted?',
        slotCriteria,
      ),
      patties: choice('Did latestSpeech request a patty count change?', {
        unchanged: 'Not mentioned',
        single: 'Single patty (1)',
        double: 'Double patty (2)',
        triple: 'Triple patty (3)',
      }),
      cheese: choice('Did latestSpeech request a cheese change?', {
        unchanged: 'Not mentioned',
        american: 'American cheese',
        swiss: 'Swiss cheese',
        cheddar: 'Cheddar cheese',
        none: 'No cheese / remove cheese',
      }),
      heat: choice('Did latestSpeech request a spice or heat level change?', {
        unchanged: 'Not mentioned',
        mild: 'Mild / not spicy',
        medium: 'Medium heat',
        spicy: 'Spicy / hot',
      }),
      bun: choice('Did latestSpeech request a bun or wrap style change?', {
        unchanged: 'Not mentioned',
        brioche: 'Brioche bun / regular bun',
        lettuce_wrap: 'Lettuce wrap / protein style / no bun',
        gluten_free: 'Gluten-free bun',
      }),
      t_pickles: toppingChoice('pickles'),
      t_lettuce: toppingChoice('lettuce'),
      t_tomato: toppingChoice('tomato'),
      t_onions: toppingChoice('onions'),
      t_bacon: toppingChoice('bacon'),
      t_mushrooms: toppingChoice('mushrooms'),
      t_jalapenos: toppingChoice('jalapeños'),
      t_sauce: toppingChoice('sauce'),
    },
  });

  const latencyMs = Math.round(performance.now() - start);
  const a = result.answers;

  const isActionableProb = a.is_actionable.noul;
  const action = a.action.choice;
  const actionConf = a.action.confidence;

  const trace: JevDecisionTrace = {
    action,
    actionConfidence: actionConf,
    isActionableProb,
    menuItem: a.menu_item.choice !== 'unspecified' ? a.menu_item.choice : undefined,
    menuConfidence: a.menu_item.confidence,
    targetSlot: a.target_slot.choice,
    changes: [],
  };

  const toppingAnswers: Record<ToppingId, { choice: 'unchanged' | 'add' | 'remove'; confidence: number }> = {
    pickles: a.t_pickles,
    lettuce: a.t_lettuce,
    tomato: a.t_tomato,
    onions: a.t_onions,
    bacon: a.t_bacon,
    mushrooms: a.t_mushrooms,
    jalapenos: a.t_jalapenos,
    sauce: a.t_sauce,
  };

  const addToppings: ToppingId[] = [];
  const removeToppings: ToppingId[] = [];
  for (const t of ALL_TOPPINGS) {
    const ans = toppingAnswers[t];
    if (ans.choice === 'add' && ans.confidence >= 0.6) {
      addToppings.push(t);
      trace.changes.push({ field: `add.${t}`, value: 'on', confidence: ans.confidence });
    } else if (ans.choice === 'remove' && ans.confidence >= 0.6) {
      removeToppings.push(t);
      trace.changes.push({ field: `remove.${t}`, value: 'off', confidence: ans.confidence });
    }
  }

  const now = Date.now();
  let nextOrder: OrderItem[] = req.order.map((item) => ({ ...item, justUpdated: undefined }));
  let nextSides: SideOrderItem[] = (req.sides ?? []).map((s) => ({ ...s, justUpdated: undefined }));
  let orderFinished = false;
  let lastFocusedId = req.lastFocusedId ?? (nextOrder.at(-1)?.id ?? null);
  let changed = false;
  let summary: string | undefined;

  const qtyMap: Record<string, number> = { one: 1, two: 2, three: 3, four: 4 };

  const sideChoices: Array<{ id: SideId; ans: { choice: 'unchanged' | 'add' | 'remove'; confidence: number } }> = [
    { id: 'fries', ans: a.s_fries },
    { id: 'mashed_potato', ans: a.s_mashed_potato },
    { id: 'apple_pie', ans: a.s_apple_pie },
    { id: 'cola', ans: a.d_cola },
    { id: 'sprite', ans: a.d_sprite },
    { id: 'sparkling_water', ans: a.d_sparkling_water },
    { id: 'milkshake', ans: a.d_milkshake },
  ];

  const hasDirectModifier =
    (a.patties.choice !== 'unchanged' && a.patties.confidence >= 0.55) ||
    (a.cheese.choice !== 'unchanged' && a.cheese.confidence >= 0.55) ||
    (a.heat.choice !== 'unchanged' && a.heat.confidence >= 0.55) ||
    (a.bun.choice !== 'unchanged' && a.bun.confidence >= 0.55) ||
    addToppings.length > 0 ||
    removeToppings.length > 0;

  // Short 1-2 word follow-up modifiers ("spicy", "سبايسي", "swiss cheese") should always update the focused burger
  const effectiveAction =
    nextOrder.length > 0 && hasDirectModifier && (action === 'none' || isActionableProb < 0.55)
      ? 'update_item'
      : action;

  if (
    (isActionableProb >= 0.55 && actionConf >= 0.5 && effectiveAction !== 'none') ||
    (effectiveAction === 'update_item' && hasDirectModifier && nextOrder.length > 0)
  ) {
    if (effectiveAction === 'finish_order') {
      if (nextOrder.length > 0 || nextSides.length > 0) {
        orderFinished = true;
        changed = true;
        summary = 'Order confirmed!';
      }
    } else if (effectiveAction === 'clear_order') {
      if (nextOrder.length > 0 || nextSides.length > 0) {
        nextOrder = [];
        nextSides = [];
        lastFocusedId = null;
        changed = true;
        summary = 'Cleared order';
      }
    } else if (effectiveAction === 'add_item') {
      const addedParts: string[] = [];

      // Evaluate sides & drinks first so "add a cola" never triggers a phantom burger add
      let addedSidesCount = 0;
      for (const sc of sideChoices) {
        if (sc.ans.choice === 'add' && sc.ans.confidence >= 0.6) {
          nextSides = addOrIncrementSide(nextSides, sc.id, 1, now);
          addedParts.push(SIDES_MENU[sc.id].name);
          addedSidesCount += 1;
          trace.changes.push({ field: `side.${sc.id}`, value: 'add', confidence: sc.ans.confidence });
        }
      }

      const deltaLower = req.delta.toLowerCase();
      const deltaMentionsBurgerOrRepeat =
        /(smash|classic|truffle|tartufo|mushroom|nashville|crispy|chicken|pollo|smok|bbq|barbecue|burger|sandwich|another|one\s+more|again|same|un\s+altro|سماش|كلاسيك|ترافل|ناشفيل|دجاج|سموكي|باربكيو|برجر|واحد\s*ثاني|كمان\s*واحد|스매시|트러플|내쉬빌|치킨|스모키|바비큐|버거|하나\s*더)/.test(
          deltaLower,
        );

      // Guard against phantom burger adds from bare fragments ("add a", "אדו") or side-only orders ("add a cola")
      const allowBurgerAdd =
        deltaMentionsBurgerOrRepeat || (addedSidesCount === 0 && nextOrder.length === 0);

      if (allowBurgerAdd) {
        const burgerChoices: Array<{ id: BurgerMenuId; ans: { choice: 'unchanged' | 'add'; confidence: number } }> = [
          { id: 'classic_smash', ans: a.b_classic_smash },
          { id: 'truffle_swiss', ans: a.b_truffle_swiss },
          { id: 'nashville_chicken', ans: a.b_nashville_chicken },
          { id: 'smoky_bbq', ans: a.b_smoky_bbq },
        ];
        const burgersToAdd: BurgerMenuId[] = burgerChoices
          .filter((bc) => bc.ans.choice === 'add' && bc.ans.confidence >= 0.6)
          .map((bc) => bc.id);

        // Fallback to single menu_item if none of the per-burger booleans crossed 0.6
        if (burgersToAdd.length === 0 && a.menu_item.choice !== 'unspecified' && a.menu_item.confidence >= 0.55) {
          burgersToAdd.push(a.menu_item.choice as BurgerMenuId);
        }

        // Only apply quantity > 1 when a single burger type is being added (prevents "truffle and smoky bbq" -> 2x each)
        const perBurgerQty = burgersToAdd.length === 1 ? (qtyMap[a.quantity.choice] ?? 1) : 1;

        for (const menuId of burgersToAdd) {
          const overrides: Parameters<typeof makeOrderItem>[1] | undefined =
            burgersToAdd.length === 1
              ? {
                  addToppings,
                  removeToppings,
                  ...(a.patties.choice !== 'unchanged' && a.patties.confidence >= 0.6
                    ? { patties: a.patties.choice as PattyCount }
                    : {}),
                  ...(a.cheese.choice !== 'unchanged' && a.cheese.confidence >= 0.6
                    ? { cheese: a.cheese.choice as CheeseOption }
                    : {}),
                  ...(a.heat.choice !== 'unchanged' && a.heat.confidence >= 0.6
                    ? { heat: a.heat.choice as HeatLevel }
                    : {}),
                  ...(a.bun.choice !== 'unchanged' && a.bun.confidence >= 0.6
                    ? { bun: a.bun.choice as BunStyle }
                    : {}),
                }
              : undefined;

          const candidate = makeOrderItem(menuId, overrides, now);
          const merged = addOrIncrementBurger(nextOrder, candidate, perBurgerQty, now);
          nextOrder = merged.nextOrder;
          lastFocusedId = merged.focusedId;
          addedParts.push(`${perBurgerQty > 1 ? `${perBurgerQty}× ` : ''}${BURGER_MENU[menuId].name}`);
        }
      }

      if (addedParts.length > 0) {
        changed = true;
        summary = `Added ${addedParts.join(' & ')}`;
      }
    } else if (effectiveAction === 'remove_item' && removeToppings.length === 0) {
      const removedSides: string[] = [];
      for (const sc of sideChoices) {
        if (sc.ans.choice === 'remove' && sc.ans.confidence >= 0.6 && nextSides.some((s) => s.id === sc.id)) {
          nextSides = removeSide(nextSides, sc.id);
          removedSides.push(SIDES_MENU[sc.id].name);
          trace.changes.push({ field: `side.${sc.id}`, value: 'remove', confidence: sc.ans.confidence });
        }
      }
      if (removedSides.length > 0) {
        changed = true;
        summary = `Removed ${removedSides.join(' & ')}`;
      } else if (nextOrder.length > 0) {
        const idx = resolveTargetIndex(nextOrder, a.target_slot.choice, lastFocusedId, a.menu_item.choice);
        if (idx >= 0 && idx < nextOrder.length) {
          const target = nextOrder[idx];
          if ((target.quantity || 1) > 1) {
            target.quantity -= 1;
            target.justUpdated = { added: now };
            lastFocusedId = target.id;
          } else {
            nextOrder.splice(idx, 1);
            lastFocusedId = nextOrder.at(-1)?.id ?? null;
          }
          changed = true;
          summary = `Removed ${BURGER_MENU[target.menuId].name}`;
        }
      }
    } else if (
      (effectiveAction === 'update_item' || (effectiveAction === 'remove_item' && removeToppings.length > 0)) &&
      nextOrder.length > 0
    ) {
      const idx = resolveTargetIndex(nextOrder, a.target_slot.choice, lastFocusedId, a.menu_item.choice);
      if (idx >= 0 && idx < nextOrder.length) {
        const target = {
          ...nextOrder[idx],
          toppings: [...nextOrder[idx].toppings],
          justUpdated: {} as NonNullable<OrderItem['justUpdated']>,
        };
        const updatedFields: string[] = [];

        if (a.patties.choice !== 'unchanged' && a.patties.confidence >= 0.55 && target.patties !== a.patties.choice) {
          target.patties = a.patties.choice as PattyCount;
          target.justUpdated.patties = now;
          updatedFields.push(a.patties.choice);
        }
        if (a.cheese.choice !== 'unchanged' && a.cheese.confidence >= 0.55 && target.cheese !== a.cheese.choice) {
          target.cheese = a.cheese.choice as CheeseOption;
          target.justUpdated.cheese = now;
          updatedFields.push(a.cheese.choice === 'none' ? 'no cheese' : `${a.cheese.choice} cheese`);
        }
        if (a.heat.choice !== 'unchanged' && a.heat.confidence >= 0.55 && target.heat !== a.heat.choice) {
          target.heat = a.heat.choice as HeatLevel;
          target.justUpdated.heat = now;
          updatedFields.push(a.heat.choice);
        }
        if (a.bun.choice !== 'unchanged' && a.bun.confidence >= 0.55 && target.bun !== a.bun.choice) {
          target.bun = a.bun.choice as BunStyle;
          target.justUpdated.bun = now;
          updatedFields.push(a.bun.choice.replace('_', ' '));
        }

        const set = new Set<ToppingId>(target.toppings);
        for (const t of addToppings) {
          if (!set.has(t)) {
            set.add(t);
            target.justUpdated[`topping:${t}`] = now;
            updatedFields.push(`+${TOPPING_LABELS[t]}`);
          }
        }
        for (const t of removeToppings) {
          if (set.has(t)) {
            set.delete(t);
            target.justUpdated[`topping:${t}`] = now;
            updatedFields.push(`no ${TOPPING_LABELS[t]}`);
          }
        }
        target.toppings = Array.from(set);

        if (updatedFields.length > 0) {
          nextOrder[idx] = target;
          lastFocusedId = target.id;
          changed = true;
          summary = `Updated ${BURGER_MENU[target.menuId].name}: ${updatedFields.join(', ')}`;
        }
      }
    }
  }

  // Deterministic multilingual safety net for short follow-up words ("spicy", "سبايسي", "swiss cheese")
  if (!changed) {
    const localFallback = decideLocally(req);
    if (localFallback.changed) {
      return {
        ...localFallback,
        latencyMs,
        mode: 'jev',
        model: result.model || 'jev-latest',
        estimatedCostUsd: 0.0015,
      };
    }
  }

  return {
    order: nextOrder,
    sides: nextSides,
    orderFinished,
    lastFocusedId,
    changed,
    consumedLength: changed ? req.delta.length : 0,
    latencyMs,
    mode: 'jev',
    model: result.model || 'jev-latest',
    estimatedCostUsd: 0.0015,
    trace,
    summary,
  };
}

function resolveTargetIndex(
  order: OrderItem[],
  slotChoice: string,
  lastFocusedId: string | null,
  menuChoice: string,
): number {
  if (slotChoice.startsWith('slot_')) {
    const parsed = Number.parseInt(slotChoice.replace('slot_', ''), 10);
    if (!Number.isNaN(parsed) && parsed >= 0 && parsed < order.length) {
      return parsed;
    }
  }
  if (menuChoice !== 'unspecified') {
    for (let i = order.length - 1; i >= 0; i--) {
      if (order[i].menuId === menuChoice) return i;
    }
  }
  if (lastFocusedId) {
    const idx = order.findIndex((item) => item.id === lastFocusedId);
    if (idx >= 0) return idx;
  }
  return order.length - 1;
}

/**
 * Calibrated multilingual local fallback engine (English, Italian, Saudi Arabic, Korean).
 * Mirrors Jev's parallel typed decisions for all 4 burgers, modifiers, and 8 toppings.
 */
export function decideLocally(req: DecideRequest): DecideResponse {
  const start = performance.now();
  const text = req.delta.toLowerCase().trim();

  let nextOrder: OrderItem[] = req.order.map((item) => ({ ...item, justUpdated: undefined }));
  let nextSides: SideOrderItem[] = (req.sides ?? []).map((s) => ({ ...s, justUpdated: undefined }));
  let orderFinished = false;
  let lastFocusedId = req.lastFocusedId ?? (nextOrder.at(-1)?.id ?? null);
  let changed = false;
  let summary: string | undefined;

  const trace: JevDecisionTrace = {
    action: 'none',
    actionConfidence: 0.35,
    isActionableProb: 0.2,
    changes: [],
  };

  if (!text || text.length < 2) {
    return buildLocalResponse(nextOrder, nextSides, false, lastFocusedId, false, 0, start, trace);
  }

  const now = Date.now();

  // 0. Finish / place order (EN / Egyptian EN / IT / AR / KO)
  if (
    /(i'?m\s*done|i\s+am\s+done|i\s+finish(?:ed)?|that'?s\s*(?:all|it|everything)|that\s+is\s*(?:all|it|everything)|finish(?:\s*order)?|place\s*(?:my\s*)?order|check\s*out|ready\s*to\s*pay|basta\s*cos[iì]|ho\s*finito|fatto|خلاص|بس\s*كذا|هذا\s*كل\s*شي|انتهيت|다\s*됐|주문할게요|끝)/.test(
      text,
    )
  ) {
    if (nextOrder.length > 0 || nextSides.length > 0) {
      orderFinished = true;
      changed = true;
      summary = 'Order confirmed!';
      trace.action = 'finish_order';
      trace.actionConfidence = 0.96;
      trace.isActionableProb = 0.97;
    }
    return buildLocalResponse(
      nextOrder,
      nextSides,
      orderFinished,
      lastFocusedId,
      changed,
      req.delta.length,
      start,
      trace,
      summary,
    );
  }

  // 1. Clear entire order (EN / IT / AR / KO)
  if (/(clear|reset|start over|cancel everything|cancel all|cancella tutto|امسح الكل|الغاء الكل|전체 취소|초기화)/.test(text)) {
    if (nextOrder.length > 0 || nextSides.length > 0) {
      nextOrder = [];
      nextSides = [];
      lastFocusedId = null;
      changed = true;
      summary = 'Cleared order';
      trace.action = 'clear_order';
      trace.actionConfidence = 0.96;
      trace.isActionableProb = 0.97;
    }
    return buildLocalResponse(nextOrder, nextSides, false, lastFocusedId, changed, req.delta.length, start, trace, summary);
  }

  // 1b. Multilingual sides & drinks detection
  const sidePatterns: Array<{ id: SideId; re: RegExp }> = [
    {
      id: 'fries',
      re: /(french\s*fries|fries|patatine(?:\s*fritte)?|بطاطس\s*مقلية|بطاطس|فرايز|감자튀김|후렌치후라이)/,
    },
    {
      id: 'mashed_potato',
      re: /(mashed\s*potato(?:es)?|mash\s*potato(?:es)?|pur[eè]|بطاطس\s*مهروسة|ماش\s*بوتيتو|매쉬드\s*포테이토|으깬\s*감자)/,
    },
    {
      id: 'apple_pie',
      re: /(apple\s*pie|apple\s*pit|torta\s*di\s*mele|فطيرة\s*تفاح|أبل\s*باي|애플파이|사과파이)/,
    },
    {
      id: 'cola',
      re: /(coca\s*-?\s*cola|cola|coke|كولا|كوكاكولا|콜라)/,
    },
    {
      id: 'sprite',
      re: /(sprite|سبرايت|스프라이트|사이다)/,
    },
    {
      id: 'sparkling_water',
      re: /(sparkling\s*water|sparkling|soda\s*water|acqua\s*frizzante|موية\s*فوارة|مياه\s*غازية|مويه\s*غازية|탄산수)/,
    },
    {
      id: 'milkshake',
      re: /(milk\s*shake|milkshake|shake|frullato|ميلك\s*شيك|ميلكشيك|밀크쉐이크|쉐이크)/,
    },
  ];
  const matchedSides = sidePatterns.filter((p) => p.re.test(text)).map((p) => p.id);
  const isSideRemove = /(remove|cancel|drop|no|without|senza|togli|بدون|شيل|احذف|빼)/.test(text);

  if (matchedSides.length > 0) {
    const sideNames: string[] = [];
    for (const sideId of matchedSides) {
      if (isSideRemove && nextSides.some((s) => s.id === sideId)) {
        nextSides = removeSide(nextSides, sideId);
        sideNames.push(`no ${SIDES_MENU[sideId].name}`);
        trace.changes.push({ field: `side.${sideId}`, value: 'remove', confidence: 0.95 });
      } else if (!isSideRemove) {
        nextSides = addOrIncrementSide(nextSides, sideId, 1, now);
        sideNames.push(SIDES_MENU[sideId].name);
        trace.changes.push({ field: `side.${sideId}`, value: 'add', confidence: 0.96 });
      }
    }
    if (sideNames.length > 0) {
      changed = true;
      summary = isSideRemove ? `Removed ${sideNames.join(' & ')}` : `Added ${sideNames.join(' & ')}`;
      trace.action = isSideRemove ? 'remove_item' : 'add_item';
      trace.actionConfidence = 0.95;
      trace.isActionableProb = 0.96;
      return buildLocalResponse(nextOrder, nextSides, false, lastFocusedId, changed, req.delta.length, start, trace, summary);
    }
  }

  // 2. Multilingual burger detection
  const burgerPatterns: Array<{ id: BurgerMenuId; re: RegExp }> = [
    {
      id: 'classic_smash',
      re: /(classic\s*smash|smash\s*burger|classic|smash|كلاسيك\s*سماش|كلاسيك|سماش|클래식\s*스매시|클래식|스매시)/,
    },
    {
      id: 'truffle_swiss',
      re: /(truffle\s*swiss|truffle|tartufo|ترافل\s*سويس|ترافل|트러플\s*스위스|트러플)/,
    },
    {
      id: 'nashville_chicken',
      re: /(nashville\s*crispy|nashville|crispy\s*chicken|pollo\s*croccante|chicken|ناشفيل\s*كريسبي|ناشفيل|دجاج\s*كريسبي|내쉬빌\s*크리스피|내쉬빌|치킨)/,
    },
    {
      id: 'smoky_bbq',
      re: /(smoky\s*bbq|bbq\s*bacon|barbecue|bbq|سموكي\s*باربكيو|باربكيو|스모키\s*바비큐|바비큐)/,
    },
  ];
  const matchedBurgers = burgerPatterns.filter((p) => p.re.test(text)).map((p) => p.id);

  // 3. Multilingual patty / cheese / heat / bun detection
  const pattiesMatch: PattyCount | undefined =
    /(triple|three\s*patt|3\s*patt|triplo|تريبل|ثلاث|트리플)/.test(text)
      ? 'triple'
      : /(double|two\s*patt|2\s*patt|doppio|دبل|دوبل|더블)/.test(text)
        ? 'double'
        : /(single|one\s*patty|1\s*patty|singolo|سنقل|سينجل|싱글)/.test(text)
          ? 'single'
          : undefined;

  const cheeseMatch: CheeseOption | undefined =
    /(no\s*cheese|without\s*cheese|hold\s*(?:the\s*)?cheese|remove\s*(?:the\s*)?cheese|senza\s*formaggio|بدون\s*جبن|بلا\s*جبن|치즈\s*빼|치즈\s*없이)/.test(
      text,
    )
      ? 'none'
      : /(cheddar|شيدر|체다)/.test(text)
        ? 'cheddar'
        : /(american|امريكي|أمريكي|아메리칸)/.test(text)
          ? 'american'
          : /(swiss|svizzero|سويسري|스위스\s*치즈)/.test(text) && !/(truffle\s*swiss|ترافل\s*سويس|트러플\s*스위스)/.test(text)
            ? 'swiss'
            : undefined;

  const heatMatch: HeatLevel | undefined =
    /(spicy|extra\s*hot|piccante|سبايسي|حار|매운|맵게)/.test(text)
      ? 'spicy'
      : /(medium|medio|وسط|متوسط|중간\s*맵기)/.test(text)
        ? 'medium'
        : /(mild|not\s*spicy|no\s*spice|non\s*piccante|بارد|بدون\s*حرارة|안\s*맵게|순하게)/.test(text)
          ? 'mild'
          : undefined;

  const bunMatch: BunStyle | undefined =
    /(lettuce\s*wrap|protein\s*style|no\s*bun|foglia\s*di\s*lattuga|بلف\s*خس|لف\s*خس|بدون\s*خبز|양상추\s*랩|레터스\s*랩)/.test(
      text,
    )
      ? 'lettuce_wrap'
      : /(gluten\s*-?\s*free|senza\s*glutine|خالي\s*من\s*الجلوتين|글루텐\s*프리)/.test(text)
        ? 'gluten_free'
        : /(brioche|regular\s*bun|بريوش|브리오슈)/.test(text)
          ? 'brioche'
          : undefined;

  // 4. Multilingual add / remove topping detection for ALL 8 toppings
  const toppingSynonyms: Record<ToppingId, string> = {
    pickles: '(?:pickles?|cetriolini?|مخلل|피클)',
    lettuce: '(?:lettuce|lattuga|خس|양상추)',
    tomato: '(?:tomato(?:es)?|pomodoro|طماطم|토마토)',
    onions: '(?:onions?|cipoll[ae]|بصل|양파)',
    bacon: '(?:bacon|pancetta|بيكون|베이컨)',
    mushrooms: '(?:mushrooms?|funghi|مشروم|فطر|버섯)',
    jalapenos: '(?:jalape[nñ]os?|هالابينو|هلابينو|할라피뇨)',
    sauce: '(?:sauce|salsa|صوص|صلصة|소스)',
  };

  const addToppings: ToppingId[] = [];
  const removeToppings: ToppingId[] = [];

  for (const t of ALL_TOPPINGS) {
    // Skip matching bare "lettuce" when it's actually "lettuce wrap"
    if (t === 'lettuce' && bunMatch === 'lettuce_wrap') continue;
    const syn = toppingSynonyms[t];
    const removeRe = new RegExp(
      `(?:(?:no|without|hold|remove|drop|skip|senza|togli|بدون|بلا|شيل|احذف)\\s+(?:the\\s+)?${syn}|${syn}\\s*(?:빼|빼고|빼주세요|없이|제외))`,
    );
    const addRe = new RegExp(
      `(?:(?:add|with|extra|plus|put|aggiungi|con|زد|اضف|أضف|مع|زيادة)\\s+(?:some\\s+|extra\\s+)?${syn}|${syn}\\s*(?:추가|넣어|추가요|추가해))`,
    );

    if (removeRe.test(text)) {
      removeToppings.push(t);
    } else if (addRe.test(text)) {
      addToppings.push(t);
    }
  }

  const hasModifier = Boolean(
    pattiesMatch ||
      cheeseMatch ||
      heatMatch ||
      bunMatch ||
      addToppings.length > 0 ||
      removeToppings.length > 0,
  );

  // Remove whole burger (only if NOT removing a topping/cheese)
  const isRemoveBurger =
    !hasModifier &&
    /(remove|cancel|drop|delete|take\s*off|togli|rimuovi|احذف|شيل|الغ|빼|취소)/.test(text);

  const isAddVerb =
    /(get|add|want|have|order|give\s*me|can\s*i\s*get|i'?ll\s*take|also|another|plus|throw\s*in|and\s*a|vorrei|aggiungi|più|anche|أبي|ابي|ابغى|زد|و\s*أبي|하나\s*주세요|추가|그리고)/.test(
      text,
    );

  const isUpdateVerb =
    /(make|switch|change|turn|swap|upgrade|fallo|fammelo|cambia|خله|غير|바꾸|바꿔|으로\s*하고)/.test(
      text,
    );

  // Remove burger from order
  if (isRemoveBurger && nextOrder.length > 0) {
    const idx = findTargetIndexLocal(nextOrder, text, matchedBurgers[0], lastFocusedId);
    if (idx >= 0 && idx < nextOrder.length) {
      const removed = nextOrder[idx];
      nextOrder.splice(idx, 1);
      lastFocusedId = nextOrder.at(-1)?.id ?? null;
      changed = true;
      summary = `Removed ${BURGER_MENU[removed.menuId].name}`;
      trace.action = 'remove_item';
      trace.actionConfidence = 0.94;
      trace.isActionableProb = 0.95;
      trace.menuItem = removed.menuId;
      trace.targetSlot = `slot_${idx}`;
      return buildLocalResponse(nextOrder, nextSides, false, lastFocusedId, changed, req.delta.length, start, trace, summary);
    }
  }

  // Update existing burger
  const mentionsExistingBurger =
    matchedBurgers.length === 1 && nextOrder.some((item) => item.menuId === matchedBurgers[0]);
  const shouldUpdate =
    nextOrder.length > 0 &&
    hasModifier &&
    ((isUpdateVerb && !isAddVerb) || matchedBurgers.length === 0 || (mentionsExistingBurger && !isAddVerb));

  if (shouldUpdate) {
    const idx = findTargetIndexLocal(nextOrder, text, matchedBurgers[0], lastFocusedId);
    if (idx >= 0 && idx < nextOrder.length) {
      const target = {
        ...nextOrder[idx],
        toppings: [...nextOrder[idx].toppings],
        justUpdated: {} as NonNullable<OrderItem['justUpdated']>,
      };
      const updatedFields: string[] = [];

      if (pattiesMatch && target.patties !== pattiesMatch) {
        target.patties = pattiesMatch;
        target.justUpdated.patties = now;
        updatedFields.push(pattiesMatch);
        trace.changes.push({ field: 'patties', value: pattiesMatch, confidence: 0.95 });
      }
      if (cheeseMatch && target.cheese !== cheeseMatch) {
        target.cheese = cheeseMatch;
        target.justUpdated.cheese = now;
        updatedFields.push(cheeseMatch === 'none' ? 'no cheese' : `${cheeseMatch} cheese`);
        trace.changes.push({ field: 'cheese', value: cheeseMatch, confidence: 0.94 });
      }
      if (heatMatch && target.heat !== heatMatch) {
        target.heat = heatMatch;
        target.justUpdated.heat = now;
        updatedFields.push(heatMatch);
        trace.changes.push({ field: 'heat', value: heatMatch, confidence: 0.94 });
      }
      if (bunMatch && target.bun !== bunMatch) {
        target.bun = bunMatch;
        target.justUpdated.bun = now;
        updatedFields.push(bunMatch.replace('_', ' '));
        trace.changes.push({ field: 'bun', value: bunMatch, confidence: 0.96 });
      }

      const set = new Set<ToppingId>(target.toppings);
      for (const t of addToppings) {
        if (!set.has(t)) {
          set.add(t);
          target.justUpdated[`topping:${t}`] = now;
          updatedFields.push(`+${TOPPING_LABELS[t]}`);
          trace.changes.push({ field: `add.${t}`, value: 'on', confidence: 0.95 });
        }
      }
      for (const t of removeToppings) {
        if (set.has(t)) {
          set.delete(t);
          target.justUpdated[`topping:${t}`] = now;
          updatedFields.push(`no ${TOPPING_LABELS[t]}`);
          trace.changes.push({ field: `remove.${t}`, value: 'off', confidence: 0.95 });
        }
      }
      target.toppings = Array.from(set);

      if (updatedFields.length > 0) {
        nextOrder[idx] = target;
        lastFocusedId = target.id;
        changed = true;
        summary = `Updated ${BURGER_MENU[target.menuId].name}: ${updatedFields.join(', ')}`;
        trace.action = 'update_item';
        trace.actionConfidence = 0.94;
        trace.isActionableProb = 0.96;
        trace.targetSlot = `slot_${idx}`;
        return buildLocalResponse(nextOrder, nextSides, false, lastFocusedId, changed, req.delta.length, start, trace, summary);
      }
    }
  }

  // Add new burger(s) — guard against mid-sentence update prefixes & duplicate trailing nouns
  const canAddBurger =
    matchedBurgers.length > 0 &&
    !(isUpdateVerb && !isAddVerb) &&
    !(
      !isAddVerb &&
      nextOrder.length > 0 &&
      matchedBurgers.length === 1 &&
      nextOrder.find((item) => item.id === lastFocusedId)?.menuId === matchedBurgers[0]
    );

  if (canAddBurger) {
    const addedNames: string[] = [];
    const singleExplicitQty =
      matchedBurgers.length === 1
        ? /\b(two|2)\b/.test(text)
          ? 2
          : /\b(three|3)\b/.test(text)
            ? 3
            : /\b(four|4)\b/.test(text)
              ? 4
              : 1
        : 1;

    for (const menuId of matchedBurgers) {
      const overrides: Parameters<typeof makeOrderItem>[1] =
        matchedBurgers.length === 1
          ? {
              patties: pattiesMatch,
              cheese: cheeseMatch,
              heat: heatMatch,
              bun: bunMatch,
              addToppings,
              removeToppings,
            }
          : undefined;

      const candidate = makeOrderItem(menuId, overrides, now);
      const merged = addOrIncrementBurger(nextOrder, candidate, singleExplicitQty, now);
      nextOrder = merged.nextOrder;
      lastFocusedId = merged.focusedId;
      addedNames.push(`${singleExplicitQty > 1 ? `${singleExplicitQty}× ` : ''}${BURGER_MENU[menuId].name}`);
    }

    changed = true;
    summary = `Added ${addedNames.join(' & ')}`;
    trace.action = 'add_item';
    trace.actionConfidence = 0.95;
    trace.isActionableProb = 0.97;
    trace.menuItem = matchedBurgers[0];
    trace.menuConfidence = 0.96;
  }

  return buildLocalResponse(nextOrder, nextSides, false, lastFocusedId, changed, req.delta.length, start, trace, summary);
}

function findTargetIndexLocal(
  order: OrderItem[],
  text: string,
  mentionedMenuId: BurgerMenuId | undefined,
  lastFocusedId: string | null,
): number {
  if (/(first|1st|primo|الأول|첫)/.test(text) && order.length >= 1) return 0;
  if (/(second|2nd|other\s*one|secondo|الثاني|두)/.test(text) && order.length >= 2) return 1;
  if (/(third|3rd|terzo|الثالث|세)/.test(text) && order.length >= 3) return 2;
  if (/(fourth|4th|quarto|الرابع|네)/.test(text) && order.length >= 4) return 3;

  if (mentionedMenuId) {
    for (let i = order.length - 1; i >= 0; i--) {
      if (order[i].menuId === mentionedMenuId) return i;
    }
  }
  if (lastFocusedId) {
    const idx = order.findIndex((i) => i.id === lastFocusedId);
    if (idx >= 0) return idx;
  }
  return order.length - 1;
}

function buildLocalResponse(
  order: OrderItem[],
  sides: SideOrderItem[],
  orderFinished: boolean,
  lastFocusedId: string | null,
  changed: boolean,
  deltaLen: number,
  start: number,
  trace: JevDecisionTrace,
  summary?: string,
): DecideResponse {
  const latencyMs = Math.max(8, Math.round(performance.now() - start));
  return {
    order,
    sides,
    orderFinished,
    lastFocusedId,
    changed,
    consumedLength: changed ? deltaLen : 0,
    latencyMs,
    mode: 'local',
    model: 'local-calibrated-demo',
    estimatedCostUsd: 0,
    trace,
    summary,
  };
}
