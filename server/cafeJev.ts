import { TypeSafeClient, choice, noul } from '@typesafe-ai/sdk';
import {
  CAFE_MENU,
  MILK_LABELS,
  SUGAR_LABELS,
  TEMP_LABELS,
  type CafeDecideRequest,
  type CafeDecideResponse,
  type CafeDrinkId,
  type CafeOrderItem,
  type CafeStage,
  type CaffeineOption,
  type DrinkTemp,
  type MilkOption,
  type SugarOption,
  type TipPercent,
} from '../shared/cafeMenu.js';
import type { JevDecisionTrace } from '../shared/menu.js';

function makeCafeItem(
  drinkId: CafeDrinkId,
  overrides?: Partial<Pick<CafeOrderItem, 'temp' | 'milk' | 'sugar' | 'caffeine'>>,
  now = Date.now(),
): CafeOrderItem {
  const d = CAFE_MENU[drinkId].defaults;
  return {
    id: `${drinkId}-${now}-${Math.random().toString(36).slice(2, 6)}`,
    drinkId,
    temp: overrides?.temp ?? d.temp,
    milk: overrides?.milk ?? d.milk,
    sugar: overrides?.sugar ?? d.sugar,
    caffeine: overrides?.caffeine ?? d.caffeine,
    justUpdated: { added: now },
  };
}

/**
 * Evaluate live cafe speech with TypeSafe's Jev (`jev-latest`)
 * including the 2-step checkout flow: ordering -> tip prompt -> confirmed.
 */
export async function decideCafeWithJev(
  req: CafeDecideRequest,
  apiKey: string,
): Promise<CafeDecideResponse> {
  const start = performance.now();
  const client = new TypeSafeClient({ apiKey });

  const orderSummary = req.order.map((item, idx) => ({
    slot: `slot_${idx}`,
    drink: CAFE_MENU[item.drinkId].name,
    temp: item.temp,
    milk: item.milk,
    sugar: item.sugar,
    caffeine: item.caffeine,
    isMostRecent: item.id === req.lastFocusedId,
  }));

  const slotCriteria: Record<string, string> = {
    latest: 'Most recently added or focused drink',
  };
  req.order.forEach((item, idx) => {
    slotCriteria[`slot_${idx}`] =
      `Drink #${idx + 1}: ${CAFE_MENU[item.drinkId].name} (${item.temp}, ${item.milk}, ${item.sugar}, ${item.caffeine})`;
  });

  const result = await client.systemOne({
    state: {
      note: 'Customer may speak any language (English, Egyptian English, Arabic, Italian, Korean). If stage is "tip", prioritize detecting their tip choice.',
      stage: req.stage,
      latestSpeech: req.delta,
      recentTranscript: req.transcript.slice(-260),
      currentOrder: orderSummary,
      menu: [
        'matcha: Matcha',
        'karak_tea: Karak Tea',
        'iced_tea: Iced Tea',
        'latte: Latte',
        'cortado: Cortado',
      ],
    },
    questions: {
      is_actionable: noul(
        'Does latestSpeech express a clear cafe action (add/modify/remove drink, say I am done, choose a tip, or clear order)?',
      ),
      action: choice('What is the customer doing in latestSpeech?', {
        add_item: 'Adding one or more drinks from the menu',
        update_item: 'Changing hot/iced, milk, sugar, or caffeine on an existing drink',
        remove_item: 'Removing a drink from the order',
        finish_order: 'Customer says they are done / finished ordering',
        select_tip: 'Customer is answering the tip question (e.g., 10%, 15%, 20%, or no tip)',
        clear_order: 'Clearing or starting the order over',
        none: 'No actionable change yet',
      }),
      drink_item: choice('Which drink is mentioned?', {
        matcha: 'Matcha',
        karak_tea: 'Karak Tea / Karak',
        iced_tea: 'Iced Tea / Ice Tea',
        latte: 'Latte / Caffè Latte',
        cortado: 'Cortado',
        unspecified: 'Not mentioned',
      }),
      target_slot: choice('Which existing drink is targeted if updating or removing?', slotCriteria),
      temp: choice('Did customer specify hot or iced?', {
        unchanged: 'Not mentioned',
        hot: 'Hot',
        iced: 'Iced / cold',
      }),
      milk: choice('Did customer specify milk?', {
        unchanged: 'Not mentioned',
        whole: 'Whole milk / regular milk',
        oat: 'Oat milk',
        almond: 'Almond milk',
        none: 'No milk / black',
      }),
      sugar: choice('Did customer specify sugar / sweetness?', {
        unchanged: 'Not mentioned',
        none: 'No sugar / unsweetened',
        less: 'Less sugar / half sweet / light sugar',
        regular: 'Regular sugar',
        extra: 'Extra sugar / extra sweet',
      }),
      caffeine: choice('Did customer specify caffeine?', {
        unchanged: 'Not mentioned',
        regular: 'Regular caffeine',
        decaf: 'Decaf / no caffeine',
        extra_shot: 'Extra shot / double shot / strong',
      }),
      tip_choice: choice('If answering the tip prompt, which tip did the customer pick?', {
        unspecified: 'Not mentioned',
        tip_0: 'No tip / zero / skip tip',
        tip_10: '10 percent tip',
        tip_15: '15 percent tip',
        tip_20: '20 percent tip',
      }),
    },
  });

  const latencyMs = Math.round(performance.now() - start);
  const a = result.answers;

  const trace: JevDecisionTrace = {
    action: a.action.choice,
    actionConfidence: a.action.confidence,
    isActionableProb: a.is_actionable.noul,
    menuItem: a.drink_item.choice !== 'unspecified' ? a.drink_item.choice : undefined,
    menuConfidence: a.drink_item.confidence,
    targetSlot: a.target_slot.choice,
    changes: [],
  };

  const now = Date.now();
  let nextOrder: CafeOrderItem[] = req.order.map((item) => ({ ...item, justUpdated: undefined }));
  let nextStage: CafeStage = req.stage;
  let nextTip: TipPercent | null = req.tipPercent;
  let lastFocusedId = req.lastFocusedId ?? (nextOrder.at(-1)?.id ?? null);
  let changed = false;
  let summary: string | undefined;
  let baristaReply: string | undefined;

  if (a.is_actionable.noul >= 0.55 && a.action.confidence >= 0.5 && a.action.choice !== 'none') {
    if (req.stage === 'tip' && a.tip_choice.choice !== 'unspecified' && a.tip_choice.confidence >= 0.55) {
      const tipMap: Record<string, TipPercent> = { tip_0: 0, tip_10: 10, tip_15: 15, tip_20: 20 };
      nextTip = tipMap[a.tip_choice.choice] ?? 0;
      nextStage = 'confirmed';
      changed = true;
      summary = nextTip === 0 ? 'Order confirmed (no tip)' : `Order confirmed with ${nextTip}% tip`;
      baristaReply =
        nextTip === 0
          ? 'All set! Your drinks are coming right up.'
          : `Thank you so much for the ${nextTip}% tip! Your drinks are coming right up.`;
      trace.changes.push({ field: 'tip', value: `${nextTip}%`, confidence: a.tip_choice.confidence });
    } else if (a.action.choice === 'finish_order' && nextOrder.length > 0 && req.stage === 'ordering') {
      nextStage = 'tip';
      changed = true;
      summary = 'Asking for tip';
      baristaReply =
        'Awesome! Before I send that to the bar, would you like to leave a tip today—10%, 15%, 20%, or no tip?';
    } else if (a.action.choice === 'clear_order') {
      nextOrder = [];
      nextStage = 'ordering';
      nextTip = null;
      lastFocusedId = null;
      changed = true;
      summary = 'Cleared order';
      baristaReply = 'No problem, we can start fresh. What can I make for you?';
    } else if (a.action.choice === 'add_item' && a.drink_item.choice !== 'unspecified' && a.drink_item.confidence >= 0.55) {
      const drinkId = a.drink_item.choice as CafeDrinkId;
      const overrides: Partial<Pick<CafeOrderItem, 'temp' | 'milk' | 'sugar' | 'caffeine'>> = {};
      if (a.temp.choice !== 'unchanged' && a.temp.confidence >= 0.6) overrides.temp = a.temp.choice as DrinkTemp;
      if (a.milk.choice !== 'unchanged' && a.milk.confidence >= 0.6) overrides.milk = a.milk.choice as MilkOption;
      if (a.sugar.choice !== 'unchanged' && a.sugar.confidence >= 0.6) overrides.sugar = a.sugar.choice as SugarOption;
      if (a.caffeine.choice !== 'unchanged' && a.caffeine.confidence >= 0.6) {
        overrides.caffeine = a.caffeine.choice as CaffeineOption;
      }

      const created = makeCafeItem(drinkId, overrides, now);
      nextOrder.push(created);
      nextStage = 'ordering';
      lastFocusedId = created.id;
      changed = true;
      summary = `Added ${CAFE_MENU[drinkId].name}`;
      baristaReply = `Got it—${TEMP_LABELS[created.temp].toLowerCase()} ${CAFE_MENU[drinkId].name} with ${MILK_LABELS[created.milk].toLowerCase()}, ${SUGAR_LABELS[created.sugar].toLowerCase()}. Anything else?`;
    } else if (a.action.choice === 'remove_item' && nextOrder.length > 0) {
      const idx = resolveCafeTarget(nextOrder, a.target_slot.choice, lastFocusedId, a.drink_item.choice);
      if (idx >= 0 && idx < nextOrder.length) {
        const removed = nextOrder[idx];
        nextOrder.splice(idx, 1);
        lastFocusedId = nextOrder.at(-1)?.id ?? null;
        changed = true;
        summary = `Removed ${CAFE_MENU[removed.drinkId].name}`;
        baristaReply = `Removed the ${CAFE_MENU[removed.drinkId].name}. Anything else?`;
      }
    } else if (a.action.choice === 'update_item' && nextOrder.length > 0) {
      const idx = resolveCafeTarget(nextOrder, a.target_slot.choice, lastFocusedId, a.drink_item.choice);
      if (idx >= 0 && idx < nextOrder.length) {
        const target = { ...nextOrder[idx], justUpdated: {} as NonNullable<CafeOrderItem['justUpdated']> };
        const fields: string[] = [];
        if (a.temp.choice !== 'unchanged' && a.temp.confidence >= 0.6 && target.temp !== a.temp.choice) {
          target.temp = a.temp.choice as DrinkTemp;
          target.justUpdated.temp = now;
          fields.push(a.temp.choice);
        }
        if (a.milk.choice !== 'unchanged' && a.milk.confidence >= 0.6 && target.milk !== a.milk.choice) {
          target.milk = a.milk.choice as MilkOption;
          target.justUpdated.milk = now;
          fields.push(MILK_LABELS[target.milk]);
        }
        if (a.sugar.choice !== 'unchanged' && a.sugar.confidence >= 0.6 && target.sugar !== a.sugar.choice) {
          target.sugar = a.sugar.choice as SugarOption;
          target.justUpdated.sugar = now;
          fields.push(SUGAR_LABELS[target.sugar]);
        }
        if (a.caffeine.choice !== 'unchanged' && a.caffeine.confidence >= 0.6 && target.caffeine !== a.caffeine.choice) {
          target.caffeine = a.caffeine.choice as CaffeineOption;
          target.justUpdated.caffeine = now;
          fields.push(a.caffeine.choice.replace('_', ' '));
        }
        if (fields.length > 0) {
          nextOrder[idx] = target;
          lastFocusedId = target.id;
          changed = true;
          summary = `Updated ${CAFE_MENU[target.drinkId].name}: ${fields.join(', ')}`;
          baristaReply = `Updated your ${CAFE_MENU[target.drinkId].name} to ${fields.join(', ')}. Anything else?`;
        }
      }
    }
  }

  return {
    order: nextOrder,
    stage: nextStage,
    tipPercent: nextTip,
    lastFocusedId,
    changed,
    consumedLength: changed ? req.delta.length : 0,
    latencyMs,
    mode: 'jev',
    model: result.model || 'jev-latest',
    estimatedCostUsd: 0.0015,
    trace,
    summary,
    baristaReply,
  };
}

function resolveCafeTarget(
  order: CafeOrderItem[],
  slotChoice: string,
  lastFocusedId: string | null,
  drinkChoice: string,
): number {
  if (slotChoice.startsWith('slot_')) {
    const parsed = Number.parseInt(slotChoice.replace('slot_', ''), 10);
    if (!Number.isNaN(parsed) && parsed >= 0 && parsed < order.length) return parsed;
  }
  if (drinkChoice !== 'unspecified') {
    for (let i = order.length - 1; i >= 0; i--) {
      if (order[i].drinkId === drinkChoice) return i;
    }
  }
  if (lastFocusedId) {
    const idx = order.findIndex((i) => i.id === lastFocusedId);
    if (idx >= 0) return idx;
  }
  return order.length - 1;
}

/**
 * Calibrated local fallback for /cafe (English, Egyptian EN, Saudi Arabic).
 */
export function decideCafeLocally(req: CafeDecideRequest): CafeDecideResponse {
  const start = performance.now();
  const text = req.delta.toLowerCase().trim();

  let nextOrder: CafeOrderItem[] = req.order.map((item) => ({ ...item, justUpdated: undefined }));
  let nextStage: CafeStage = req.stage;
  let nextTip: TipPercent | null = req.tipPercent;
  let lastFocusedId = req.lastFocusedId ?? (nextOrder.at(-1)?.id ?? null);
  let changed = false;
  let summary: string | undefined;
  let baristaReply: string | undefined;

  const trace: JevDecisionTrace = {
    action: 'none',
    actionConfidence: 0.35,
    isActionableProb: 0.2,
    changes: [],
  };

  if (!text || text.length < 2) {
    return buildCafeLocal(nextOrder, nextStage, nextTip, lastFocusedId, false, 0, start, trace);
  }

  const now = Date.now();

  // 1. If in tip stage, detect tip answer first
  if (req.stage === 'tip') {
    let pickedTip: TipPercent | null = null;
    if (/(no\s*tip|zero|skip|none|بدون|لا|ما\s*أبي|0\s*%)/.test(text)) pickedTip = 0;
    else if (/(20|٢٠|twenty)/.test(text)) pickedTip = 20;
    else if (/(15|١٥|fifteen)/.test(text)) pickedTip = 15;
    else if (/(10|١٠|ten)/.test(text)) pickedTip = 10;

    if (pickedTip !== null) {
      nextTip = pickedTip;
      nextStage = 'confirmed';
      changed = true;
      summary = pickedTip === 0 ? 'Order confirmed (no tip)' : `Order confirmed with ${pickedTip}% tip`;
      baristaReply =
        pickedTip === 0
          ? 'All set! Your drinks are coming right up.'
          : `Thank you so much for the ${pickedTip}% tip! Your drinks are coming right up.`;
      trace.action = 'select_tip';
      trace.actionConfidence = 0.96;
      trace.isActionableProb = 0.97;
      trace.changes.push({ field: 'tip', value: `${pickedTip}%`, confidence: 0.96 });
      return buildCafeLocal(
        nextOrder,
        nextStage,
        nextTip,
        lastFocusedId,
        changed,
        req.delta.length,
        start,
        trace,
        summary,
        baristaReply,
      );
    }
  }

  // 2. Finish order -> move to Tip Prompt stage!
  if (
    /(i'?m\s*done|i\s+am\s+done|i\s+finish(?:ed)?|that'?s\s*(?:all|it|everything)|check\s*out|خلاص|بس\s*كذا|هذا\s*كل\s*شي|انتهيت)/.test(
      text,
    )
  ) {
    if (nextOrder.length > 0 && req.stage === 'ordering') {
      nextStage = 'tip';
      changed = true;
      summary = 'Asking for tip';
      baristaReply =
        'Awesome! Before I send that to the bar, would you like to leave a tip today—10%, 15%, 20%, or no tip?';
      trace.action = 'finish_order';
      trace.actionConfidence = 0.96;
      trace.isActionableProb = 0.97;
    }
    return buildCafeLocal(
      nextOrder,
      nextStage,
      nextTip,
      lastFocusedId,
      changed,
      req.delta.length,
      start,
      trace,
      summary,
      baristaReply,
    );
  }

  // 3. Clear order
  if (/(clear|reset|start\s*over|cancel\s*all|امسح\s*الكل)/.test(text)) {
    nextOrder = [];
    nextStage = 'ordering';
    nextTip = null;
    lastFocusedId = null;
    changed = true;
    summary = 'Cleared order';
    baristaReply = 'No problem, starting fresh! What can I make for you?';
    trace.action = 'clear_order';
    trace.actionConfidence = 0.95;
    trace.isActionableProb = 0.96;
    return buildCafeLocal(nextOrder, nextStage, nextTip, lastFocusedId, changed, req.delta.length, start, trace, summary, baristaReply);
  }

  // 4. Detect drinks (may mention multiple in one sentence, e.g. "hot Karak Tea and a decaf Cortado")
  const drinkPatterns: Array<{ id: CafeDrinkId; re: RegExp }> = [
    { id: 'matcha', re: /(matcha|ماتشا)/ },
    { id: 'karak_tea', re: /(karak(?:\s*tea)?|كرك|شاهي\s*كرك)/ },
    { id: 'iced_tea', re: /(iced?\s*tea|آيس\s*تي|شاي\s*مثلج)/ },
    { id: 'latte', re: /(latte|لاتيه)/ },
    { id: 'cortado', re: /(cortado|كورتادو)/ },
  ];

  const matchedDrinks = drinkPatterns.filter((p) => p.re.test(text)).map((p) => p.id);

  // Detect modifiers
  const tempMatch: DrinkTemp | undefined =
    /(iced|cold|on\s*ice|بارد|مثلج)/.test(text)
      ? 'iced'
      : /(hot|warm|حار|ساخن)/.test(text)
        ? 'hot'
        : undefined;

  const milkMatch: MilkOption | undefined =
    /(no\s*milk|without\s*milk|black|بدون\s*حليب)/.test(text)
      ? 'none'
      : /(oat(?:\s*milk)?|شوفان)/.test(text)
        ? 'oat'
        : /(almond(?:\s*milk)?|لوز)/.test(text)
          ? 'almond'
          : /(whole(?:\s*milk)?|regular\s*milk|حليب\s*كامل)/.test(text)
            ? 'whole'
            : undefined;

  const sugarMatch: SugarOption | undefined =
    /(no\s*sugar|zero\s*sugar|unsweetened|بدون\s*سكر)/.test(text)
      ? 'none'
      : /(less\s*sugar|half\s*sweet|light\s*sugar|سكر\s*خفيف|سكر\s*قليل)/.test(text)
        ? 'less'
        : /(extra\s*sugar|extra\s*sweet|very\s*sweet|سكر\s*زيادة)/.test(text)
          ? 'extra'
          : /(regular\s*sugar|normal\s*sugar|سكر\s*عادي)/.test(text)
            ? 'regular'
            : undefined;

  const caffeineMatch: CaffeineOption | undefined =
    /(decaf|no\s*caffeine|ديكاف|بدون\s*كافيين)/.test(text)
      ? 'decaf'
      : /(extra\s*shot|double\s*shot|strong|إكسترا\s*شوت|دبل\s*شوت)/.test(text)
        ? 'extra_shot'
        : /(regular\s*caffeine)/.test(text)
          ? 'regular'
          : undefined;

  const hasMod = Boolean(tempMatch || milkMatch || sugarMatch || caffeineMatch);
  const isRemove = /(remove|cancel|drop|delete|شيل|احذف)/.test(text);

  if (isRemove && nextOrder.length > 0) {
    const idx = resolveCafeTarget(nextOrder, 'latest', lastFocusedId, matchedDrinks[0] || 'unspecified');
    const removed = nextOrder[idx];
    nextOrder.splice(idx, 1);
    lastFocusedId = nextOrder.at(-1)?.id ?? null;
    changed = true;
    summary = `Removed ${CAFE_MENU[removed.drinkId].name}`;
    baristaReply = `Removed the ${CAFE_MENU[removed.drinkId].name}. Anything else?`;
    trace.action = 'remove_item';
    trace.actionConfidence = 0.94;
    trace.isActionableProb = 0.95;
    return buildCafeLocal(nextOrder, nextStage, nextTip, lastFocusedId, changed, req.delta.length, start, trace, summary, baristaReply);
  }

  // Add drink(s) — split clause by "and" when 2 drinks are mentioned so modifiers bind to the right drink!
  if (matchedDrinks.length > 0) {
    const segments = matchedDrinks.length > 1 ? text.split(/\b(?:and|و)\b/) : [text];
    const addedNames: string[] = [];

    for (const drinkId of matchedDrinks) {
      const seg =
        segments.find((s) => drinkPatterns.find((p) => p.id === drinkId)?.re.test(s)) || text;

      const segTemp: DrinkTemp | undefined = /(iced|cold|بارد|مثلج)/.test(seg)
        ? 'iced'
        : /(hot|warm|حار|ساخن)/.test(seg)
          ? 'hot'
          : undefined;
      const segMilk: MilkOption | undefined = /(no\s*milk|بدون\s*حليب)/.test(seg)
        ? 'none'
        : /(oat|شوفان)/.test(seg)
          ? 'oat'
          : /(almond|لوز)/.test(seg)
            ? 'almond'
            : /(whole)/.test(seg)
              ? 'whole'
              : undefined;
      const segSugar: SugarOption | undefined = /(no\s*sugar|بدون\s*سكر)/.test(seg)
        ? 'none'
        : /(less\s*sugar|سكر\s*خفيف)/.test(seg)
          ? 'less'
          : /(extra\s*sugar|extra\s*sweet|سكر\s*زيادة)/.test(seg)
            ? 'extra'
            : undefined;
      const segCaf: CaffeineOption | undefined = /(decaf|ديكاف)/.test(seg)
        ? 'decaf'
        : /(extra\s*shot|double\s*shot|دبل\s*شوت)/.test(seg)
          ? 'extra_shot'
          : undefined;

      const created = makeCafeItem(
        drinkId,
        {
          temp: segTemp,
          milk: segMilk,
          sugar: segSugar,
          caffeine: segCaf,
        },
        now,
      );
      nextOrder.push(created);
      lastFocusedId = created.id;
      addedNames.push(CAFE_MENU[drinkId].name);
    }

    nextStage = 'ordering';
    changed = true;
    summary = `Added ${addedNames.join(' & ')}`;
    baristaReply = `Got it—${addedNames.join(' and ')} added! Anything else?`;
    trace.action = 'add_item';
    trace.actionConfidence = 0.95;
    trace.isActionableProb = 0.97;
    trace.menuItem = matchedDrinks[0];
    trace.menuConfidence = 0.96;
    return buildCafeLocal(nextOrder, nextStage, nextTip, lastFocusedId, changed, req.delta.length, start, trace, summary, baristaReply);
  }

  // Update latest drink if modifiers mentioned without a new drink
  if (hasMod && nextOrder.length > 0) {
    const idx = resolveCafeTarget(nextOrder, 'latest', lastFocusedId, 'unspecified');
    const target = { ...nextOrder[idx], justUpdated: {} as NonNullable<CafeOrderItem['justUpdated']> };
    const fields: string[] = [];
    if (tempMatch && target.temp !== tempMatch) {
      target.temp = tempMatch;
      target.justUpdated.temp = now;
      fields.push(tempMatch);
    }
    if (milkMatch && target.milk !== milkMatch) {
      target.milk = milkMatch;
      target.justUpdated.milk = now;
      fields.push(MILK_LABELS[milkMatch]);
    }
    if (sugarMatch && target.sugar !== sugarMatch) {
      target.sugar = sugarMatch;
      target.justUpdated.sugar = now;
      fields.push(SUGAR_LABELS[sugarMatch]);
    }
    if (caffeineMatch && target.caffeine !== caffeineMatch) {
      target.caffeine = caffeineMatch;
      target.justUpdated.caffeine = now;
      fields.push(caffeineMatch.replace('_', ' '));
    }
    if (fields.length > 0) {
      nextOrder[idx] = target;
      lastFocusedId = target.id;
      changed = true;
      summary = `Updated ${CAFE_MENU[target.drinkId].name}: ${fields.join(', ')}`;
      baristaReply = `Updated your ${CAFE_MENU[target.drinkId].name} to ${fields.join(', ')}. Anything else?`;
      trace.action = 'update_item';
      trace.actionConfidence = 0.94;
      trace.isActionableProb = 0.96;
    }
  }

  return buildCafeLocal(nextOrder, nextStage, nextTip, lastFocusedId, changed, req.delta.length, start, trace, summary, baristaReply);
}

function buildCafeLocal(
  order: CafeOrderItem[],
  stage: CafeStage,
  tipPercent: TipPercent | null,
  lastFocusedId: string | null,
  changed: boolean,
  deltaLen: number,
  start: number,
  trace: JevDecisionTrace,
  summary?: string,
  baristaReply?: string,
): CafeDecideResponse {
  const latencyMs = Math.max(8, Math.round(performance.now() - start));
  return {
    order,
    stage,
    tipPercent,
    lastFocusedId,
    changed,
    consumedLength: changed ? deltaLen : 0,
    latencyMs,
    mode: 'local',
    model: 'local-calibrated-demo',
    estimatedCostUsd: 0,
    trace,
    summary,
    baristaReply,
  };
}
