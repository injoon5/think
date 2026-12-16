/**
 * Link previews, run after `vite build` (see the build script).
 *
 * 1. Screenshots /og (home) and /og/<app> from the built site at 1200x630 into
 *    dist/client/og.png and dist/client/og/<app>.png. Those routes draw the
 *    cards with the app's own components and CSS.
 * 2. Writes a copy of the page shell for every app and chapter URL
 *    (energy.html, energy/coal.html, …) with its own title, description and
 *    og/twitter tags. Crawlers don't run JS, and Cloudflare serves /energy from
 *    energy.html. Other URLs still fall back to index.html, which gets the home tags.
 *
 * Needs Playwright's Chromium: `pnpm exec playwright install chromium-headless-shell`.
 */
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { createServer, preview } from 'vite';
import { chromium } from 'playwright';

const SITE = 'https://think.ij5.dev';
const OUT = 'dist/client';
const SIZE = { width: 1200, height: 630 };
const HOME = { title: 'think', description: '카드로 외우는 미니 앱 모음' };

// App data, loaded through Vite for import.meta.glob. Drafts never ship.
const loader = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error' });
const { allApps } = await loader.ssrLoadModule('/src/apps/registry.ts');
const { runTitle } = await loader.ssrLoadModule('/src/kit/run.ts');
await loader.close();
const apps = allApps.filter((a) => !a.draft);

/* 1. Images ------------------------------------------------------------- */

const server = await preview({ preview: { port: 4319, strictPort: true }, logLevel: 'error' });
const origin = 'http://localhost:4319';
let browser;
try {
  browser = await chromium.launch();
} catch (e) {
  await server.close();
  console.error('og: Chromium is missing. Run `pnpm exec playwright install chromium-headless-shell` once.');
  throw e;
}

/** Image URL with a content hash, so a changed image isn't served from a crawler's cache. */
const images = new Map();
try {
  const page = await browser.newPage({ viewport: SIZE, colorScheme: 'light' });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  for (const [route, file] of [['/og', 'og.png'], ...apps.map((a) => [`/og/${a.slug}`, `og/${a.slug}.png`])]) {
    await page.goto(origin + route);
    await page.waitForSelector('html[data-og-ready]', { timeout: 15_000 });
    if (errors.length) throw new Error(`og: ${route}: ${errors.join('; ')}`);
    const png = await page.screenshot({ type: 'png' });
    await mkdir(dirname(join(OUT, file)), { recursive: true });
    await writeFile(join(OUT, file), png);
    images.set(route, `${SITE}/${file}?v=${createHash('sha256').update(png).digest('hex').slice(0, 8)}`);
  }
} finally {
  await browser.close();
  await server.close();
}

/* 2. Pages -------------------------------------------------------------- */

const shell = await readFile(join(OUT, 'index.html'), 'utf8');
if (shell.includes('og:title')) throw new Error('og: index.html already has og tags; run `vite build` first');
const esc = (s) => s.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

function page({ path, title, description, image, alt }) {
  const tags = [
    ['og:type', 'website'],
    ['og:site_name', 'think'],
    ['og:locale', 'ko_KR'],
    ['og:url', SITE + path],
    ['og:title', title],
    ['og:description', description],
    ['og:image', image],
    ['og:image:width', String(SIZE.width)],
    ['og:image:height', String(SIZE.height)],
    ['og:image:alt', alt],
  ]
    .map(([k, v]) => `<meta property="${k}" content="${esc(v)}">`)
    .concat(`<meta name="twitter:card" content="summary_large_image">`, `<link rel="canonical" href="${esc(SITE + path)}">`)
    .join('');
  const out = shell
    .replace(/<title>[^<]*<\/title>/, `<title>${esc(title)}</title>`)
    .replace(/<meta name="description" content="[^"]*">/, `<meta name="description" content="${esc(description)}">`)
    .replace('</head>', `${tags}</head>`);
  if (out === shell || !out.includes(`<title>${esc(title)}</title>`)) throw new Error('og: the page shell changed; update scripts/og.mjs');
  return out;
}

const files = [['index.html', page({ path: '/', ...HOME, image: images.get('/og'), alt: 'think' })]];
for (const app of apps) {
  const description = app.description ?? `${app.subject ? `${app.subject} ` : ''}${app.title}`;
  const image = images.get(`/og/${app.slug}`);
  const alt = app.title;
  files.push([`${app.slug}.html`, page({ path: `/${app.slug}`, title: `${app.title} - think`, description, image, alt })]);
  for (const id of ['all', ...app.chapters.map((c) => c.id)]) {
    const ch = app.chapters.find((c) => c.id === id);
    files.push([
      `${app.slug}/${id}.html`,
      page({ path: `/${app.slug}/${id}`, title: runTitle(app, id), description: ch?.description ?? description, image, alt }),
    ]);
  }
}
for (const [file, html] of files) {
  await mkdir(dirname(join(OUT, file)), { recursive: true });
  await writeFile(join(OUT, file), html);
}
console.log(`og: ${images.size} images, ${files.length} pages`);
