import type { MenuFile } from '../shared/menuFile';
import { applyIntent, type Intent, type TableState } from '../shared/order';
import { understandLocally } from '../shared/understand';
import { understandWithJev, type JevTrace } from './menuJev';

export interface DecideRequest {
  delta: string;
  state: TableState;
}

export interface DecideResponse {
  state: TableState;
  changed: boolean;
  reply: string | null;
  summary: string | null;
  latencyMs: number;
  mode: 'jev' | 'local';
  model: string;
  estimatedCostUsd: number;
  trace: JevTrace;
}

const jevCostPerCallUsd = 0.00012;

function withLocalCounts(jev: Intent, local: Intent): Intent {
  const add = jev.add.map((request) => {
    const heard = local.add.find((l) => l.itemId === request.itemId);
    if (heard) return { ...request, quantity: heard.quantity, guestIds: request.guestIds.length ? request.guestIds : heard.guestIds };
    return jev.add.length > 1 ? { ...request, quantity: 1, guestIds: request.guestIds.slice(0, 1) } : request;
  });
  for (const heard of local.add) if (!add.some((r) => r.itemId === heard.itemId)) add.push(heard);
  return { ...jev, add, remove: [...new Set([...jev.remove, ...local.remove])] };
}

/** Works out what the guest's latest words change, with Jev when there's a key and the menu's own words otherwise */
export async function decide(menu: MenuFile, request: DecideRequest, typesafeKey: string | undefined): Promise<DecideResponse> {
  const started = performance.now();
  const speech = request.delta.trim();
  if (typesafeKey) {
    try {
      const { intent, trace } = await understandWithJev(menu, request.state, speech, typesafeKey);
      const local = understandLocally(menu, request.state, speech);
      const applied = applyIntent(menu, request.state, withLocalCounts(intent, local));
      return {
        ...applied,
        latencyMs: Math.round(performance.now() - started),
        mode: 'jev',
        model: 'jev-latest',
        estimatedCostUsd: jevCostPerCallUsd,
        trace,
      };
    } catch (error) {
      console.error('[jev] falling back to local matching:', error);
    }
  }
  const intent = understandLocally(menu, request.state, speech);
  const applied = applyIntent(menu, request.state, intent);
  return {
    ...applied,
    latencyMs: Math.round(performance.now() - started),
    mode: 'local',
    model: 'local-menu-matching',
    estimatedCostUsd: 0,
    trace: {
      action: applied.changed ? 'matched' : 'none',
      actionConfidence: applied.changed ? 0.9 : 0.3,
      isActionableProb: applied.changed ? 0.9 : 0.2,
      items: [...intent.add.map((a) => `${a.itemId}:add`), ...intent.remove.map((id) => `${id}:remove`)],
      changes: [],
    },
  };
}
