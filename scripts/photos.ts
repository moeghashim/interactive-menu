import { access, mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import sharp from 'sharp';
import type { MenuFile, MenuItem } from '../shared/menuFile';

export type DrawPhoto = (prompt: string) => Promise<Uint8Array>;

const imageModel = 'gemini-3.1-flash-image';

export function photoPrompt(item: MenuItem, menu: MenuFile): string {
  return [
    `A photorealistic studio food photograph of ${item.name} from ${menu.restaurant.name}`,
    item.description ? `: ${item.description}` : '.',
    item.ingredients?.length ? ` Made with ${item.ingredients.join(', ')}.` : '',
    ' Served the way the restaurant would bring it to the table, seen from a 45-degree angle.',
    ' The dish floats alone on a pure black background with soft light falling off into darkness at the edges,',
    ' so it blends into a dark menu page; no table, surface, or props.',
    ' Square framing with the dish centred and filling about two thirds of the frame. No text, logos, people, or hands.',
  ].join('');
}

export async function drawWithGemini(prompt: string): Promise<Uint8Array> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error('Set GEMINI_API_KEY so Angkor can draw the dishes that have no photo.');
  const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${imageModel}:generateContent`, {
    method: 'POST',
    headers: { 'x-goog-api-key': key, 'content-type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { responseModalities: ['IMAGE'], imageConfig: { aspectRatio: '1:1' } },
    }),
  });
  const body = (await response.json()) as {
    error?: { message: string };
    candidates?: { content?: { parts?: { inlineData?: { data: string } }[] } }[];
  };
  const image = body.candidates?.[0]?.content?.parts?.find((part) => part.inlineData)?.inlineData?.data;
  if (!image) throw new Error(`Gemini drew no photo: ${body.error?.message ?? response.statusText}`);
  return sharp(Buffer.from(image, 'base64')).resize(800, 800).jpeg({ quality: 82 }).toBuffer();
}

async function exists(path: string): Promise<boolean> {
  return access(path).then(
    () => true,
    () => false,
  );
}

export async function fillMissingPhotos(menu: MenuFile, photosDir: string, draw: DrawPhoto): Promise<{ menu: MenuFile; drawn: string[] }> {
  await mkdir(photosDir, { recursive: true });
  const drawn: string[] = [];
  const items: MenuItem[] = [];
  for (const item of menu.items) {
    if (item.photo) {
      items.push(item);
      continue;
    }
    const photo = `${item.id}-generated.jpg`;
    if (!(await exists(join(photosDir, photo)))) {
      await writeFile(join(photosDir, photo), await draw(photoPrompt(item, menu)));
      drawn.push(item.name);
    }
    items.push({ ...item, photo });
  }
  return { menu: { ...menu, items }, drawn };
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(import.meta.dirname, 'photos.ts')) {
  const menuDir = resolve(process.argv[2] ?? '');
  const menuPath = join(menuDir, 'menu.json');
  const menu = JSON.parse(await readFile(menuPath, 'utf8')) as MenuFile;
  const filled = await fillMissingPhotos(menu, join(menuDir, 'photos'), drawWithGemini);
  for (const name of filled.drawn) console.log(`Drew a photo for ${name}`);
  if (filled.menu.items.some((item, index) => item.photo !== menu.items[index]?.photo)) {
    await writeFile(menuPath, `${JSON.stringify(filled.menu, null, 2)}\n`);
  }
}
