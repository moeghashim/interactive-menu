#!/usr/bin/env node
import { spawn, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const usage = `Builds a restaurant's voice menu from its menu file.

  pnpm dev <menu-dir>           Run it locally with live voice and ordering
  pnpm generate <menu-dir>      Build the site into dist/<slug>
  pnpm deploy-menu <menu-dir>   Build it and publish it on Cloudflare Pages at <slug>.pages.dev

A menu directory holds menu.json and a photos folder, such as menus/jevtore-burgers.
Each item with no photo gets one drawn with Gemini, saved as photos/<item-id>-generated.jpg.
Voice needs GEMINI_API_KEY. Jev needs TYPESAFE_API_KEY; without it, orders are matched with the menu's own words.`;

const [command, dir] = process.argv.slice(2);
if (!command || !dir || !['dev', 'generate', 'deploy-menu'].includes(command)) {
  console.log(usage);
  process.exit(command ? 1 : 0);
}

const menuDir = resolve(dir);
const drawn = spawnSync('pnpm', ['exec', 'tsx', 'scripts/photos.ts', menuDir], { stdio: 'inherit' });
if (drawn.status !== 0) process.exit(drawn.status ?? 1);
const menu = JSON.parse(readFileSync(join(menuDir, 'menu.json'), 'utf8'));
const slug = menu.restaurant.slug;
const env = { ...process.env, MENU: menuDir };

function run(cmd, args, options = {}) {
  const result = spawnSync(cmd, args, { stdio: options.input ? ['pipe', 'inherit', 'inherit'] : 'inherit', env, ...options });
  if (result.status !== 0) process.exit(result.status ?? 1);
  return result;
}

if (command === 'dev') {
  const apiPort = process.env.API_PORT || '8788';
  const children = [
    spawn('pnpm', ['exec', 'wrangler', 'pages', 'dev', join('.pages-dev', slug), '--port', apiPort, '--compatibility-date', '2026-07-22'], { stdio: 'inherit', env }),
    spawn('pnpm', ['exec', 'vite', ...process.argv.slice(4)], { stdio: 'inherit', env }),
  ];
  const stop = () => children.forEach((child) => child.kill());
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
} else {
  run('pnpm', ['exec', 'tsc', '-b']);
  run('pnpm', ['exec', 'vite', 'build']);
  const out = join('dist', slug);
  console.log(`Built ${out}`);
  if (command === 'deploy-menu') {
    const project = slug;
    const created = spawnSync('pnpm', ['exec', 'wrangler', 'pages', 'project', 'create', project, '--production-branch', 'main', '--force'], { env, encoding: 'utf8' });
    if (created.status !== 0 && !/already exists/i.test(`${created.stdout}${created.stderr}`)) {
      console.error(`${created.stdout}${created.stderr}`);
      process.exit(1);
    }
    for (const name of ['GEMINI_API_KEY', 'TYPESAFE_API_KEY']) {
      if (process.env[name]) run('pnpm', ['exec', 'wrangler', 'pages', 'secret', 'put', name, '--project-name', project], { input: process.env[name] });
    }
    run('pnpm', ['exec', 'wrangler', 'pages', 'deploy', out, '--project-name', project, '--branch', 'main', '--commit-dirty=true']);
    console.log(`${menu.restaurant.name} is live at https://${project}.pages.dev`);
  }
}
