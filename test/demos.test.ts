import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { checkMenuFile, exclusionReasons, itemById, type MenuFile } from '../shared/menuFile';
import { applyIntent, emptyTable, type TableState } from '../shared/order';
import { understandLocally } from '../shared/understand';

const menus = readdirSync('menus').map((slug) => checkMenuFile(JSON.parse(readFileSync(`menus/${slug}/menu.json`, 'utf8')) as MenuFile));

function replay(menu: MenuFile, demoId: string): TableState {
  const demo = menu.demos?.find((d) => d.id === demoId);
  assert.ok(demo, `${menu.restaurant.slug} has demo ${demoId}`);
  let state = emptyTable();
  for (const line of demo.lines.filter((l) => l.speaker === 'guest')) state = applyIntent(menu, state, understandLocally(menu, state, line.text)).state;
  return state;
}

for (const menu of menus) {
  test(`${menu.restaurant.slug}: every demo ends with an order for the server`, () => {
    for (const demo of menu.demos ?? []) {
      const state = replay(menu, demo.id);
      assert.equal(state.stage, 'sent', demo.id);
      assert.ok(state.order.length > 0, demo.id);
    }
  });
}

test('cantina: the Arabic halal table gets only dishes that fit its rules', () => {
  const menu = menus.find((m) => m.restaurant.slug === 'jevtore-cantina');
  assert.ok(menu);
  const state = replay(menu, 'ar-SA');
  assert.ok(state.rules.includes('halal'));
  for (const line of state.order) assert.deepEqual(exclusionReasons(menu, itemById(menu, line.itemId), state.rules, state.avoid), [], line.itemId);
});

test('cantina: a guest named after a dish gets that dish', () => {
  const menu = menus.find((m) => m.restaurant.slug === 'jevtore-cantina');
  assert.ok(menu);
  let state = emptyTable();
  for (const text of ['We are 2 adults and 1 kid', 'Churros for the kid, elote and guacamole for the table']) {
    state = applyIntent(menu, state, understandLocally(menu, state, text)).state;
  }
  const kid = state.guests.find((g) => g.kind === 'kid');
  assert.ok(kid);
  assert.deepEqual(
    state.order.map((l) => [l.itemId, l.guestId]),
    [
      ['churros', kid.id],
      ['elote', 'table'],
      ['guacamole', 'table'],
    ],
  );
});

test('cantina: voice leaves off dishes with an allergen the table asked to avoid', () => {
  const menu = menus.find((m) => m.restaurant.slug === 'jevtore-cantina');
  assert.ok(menu);
  let state = emptyTable();
  for (const text of ['No dairy please', 'Elote and guacamole']) {
    state = applyIntent(menu, state, understandLocally(menu, state, text)).state;
  }
  assert.deepEqual(state.avoid, ['dairy']);
  assert.deepEqual(
    state.order.map((l) => l.itemId),
    ['guacamole'],
  );
});

test('cantina: the guest who skips pork gets no dish with pork', () => {
  const menu = menus.find((m) => m.restaurant.slug === 'jevtore-cantina');
  assert.ok(menu);
  const state = replay(menu, 'en-US');
  const guest = state.guests.find((g) => g.rules.includes('no_pork'));
  assert.ok(guest);
  const theirs = state.order.filter((l) => l.guestId === guest.id);
  assert.ok(theirs.length > 0);
  for (const line of theirs) assert.ok(!line.extras.includes('pork') && (itemById(menu, line.itemId).dietary ?? []).includes('no_pork'), line.itemId);
});
