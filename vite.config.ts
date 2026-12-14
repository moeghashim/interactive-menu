import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';
import { checkMenuFile, type MenuFile } from './shared/menuFile';

const menuDir = resolve(process.env.MENU || 'menus/jevtore-burgers');
const menu = checkMenuFile(JSON.parse(readFileSync(join(menuDir, 'menu.json'), 'utf8')) as MenuFile);
const devAssets = resolve('.pages-dev', menu.restaurant.slug);
const apiPort = process.env.API_PORT || '8788';

function menuPlugin(): Plugin {
  return {
    name: 'menu-file',
    resolveId: (id) => (id === 'virtual:menu' ? '\0virtual:menu' : undefined),
    load: (id) => (id === '\0virtual:menu' ? `export default ${JSON.stringify(menu)};` : undefined),
    transformIndexHtml: (html) => html.replace(/<title>.*<\/title>/, `<title>${menu.restaurant.name}</title>`),
    configureServer(server) {
      mkdirSync(devAssets, { recursive: true });
      writeFileSync(join(devAssets, 'menu.json'), JSON.stringify(menu));
      server.middlewares.use('/photos', (req, res, next) => {
        const file = join(menuDir, 'photos', decodeURIComponent((req.url ?? '').split('?')[0]));
        if (!file.startsWith(join(menuDir, 'photos')) || !existsSync(file)) return next();
        res.setHeader('content-type', file.endsWith('.png') ? 'image/png' : file.endsWith('.webp') ? 'image/webp' : 'image/jpeg');
        res.end(readFileSync(file));
      });
    },
    writeBundle(options) {
      const out = options.dir ?? 'dist';
      writeFileSync(join(out, 'menu.json'), JSON.stringify(menu));
      if (existsSync(join(menuDir, 'photos'))) cpSync(join(menuDir, 'photos'), join(out, 'photos'), { recursive: true });
    },
  };
}

export default defineConfig({
  plugins: [menuPlugin(), react(), tailwindcss()],
  build: { outDir: `dist/${menu.restaurant.slug}`, emptyOutDir: true },
  server: {
    port: 5173,
    proxy: {
      '/api': { target: `http://localhost:${apiPort}`, changeOrigin: true },
      '/ws': { target: `ws://localhost:${apiPort}`, ws: true },
    },
  },
});
