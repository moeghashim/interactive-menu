import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import type { MenuFile } from '../shared/menuFile';
import { fillMissingPhotos } from '../scripts/photos';

test('Angkor draws a photo only for items without one, and keeps it for later builds', async () => {
  const menu = JSON.parse(readFileSync('menus/jevtore-cafe/menu.json', 'utf8')) as MenuFile;
  const [first, second] = menu.items;
  assert.ok(first && second);
  menu.items[0] = { ...first, photo: '' };
  const photosDir = join(await mkdtemp(join(tmpdir(), 'angkor-photos-')), 'photos');
  const prompts: string[] = [];
  const draw = async (prompt: string) => {
    prompts.push(prompt);
    return new TextEncoder().encode('drawn');
  };
  const filled = await fillMissingPhotos(menu, photosDir, draw);
  assert.deepEqual(filled.drawn, [first.name]);
  assert.match(prompts[0] ?? '', new RegExp(`${first.name} from Jevtore Café`));
  assert.equal(await readFile(join(photosDir, `${first.id}-generated.jpg`), 'utf8'), 'drawn');
  assert.equal(filled.menu.items[0]?.photo, `${first.id}-generated.jpg`);
  assert.equal(filled.menu.items[1]?.photo, second.photo);
  const again = await fillMissingPhotos(menu, photosDir, draw);
  assert.deepEqual(again.drawn, []);
  assert.equal(prompts.length, 1);
});
