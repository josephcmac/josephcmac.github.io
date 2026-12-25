/** Builds what the page loads from its sources, into the folder of the page.
 *
 *     node tools/build.mjs
 *
 * app.js, app.css     the game: React, the rules, the shop and the ledger, from `src/main.tsx`
 * jewel.js            the bracelet and Three.js, from `src/jewel/script.ts`. The page loads it once the shop is there
 * words.en.js         the words of one language, from `src/words/`
 * fonts.css, fonts/   the pixel fonts: files of their own, so that a browser fetches only what it needs
 * THIRD-PARTY.txt     the licence of every package whose code or font is in these files
 *
 * All scripts are classic ones, so the page also works when it is opened from the disk. `jewel.js` has a build call of
 * its own, because a dynamic import would be folded into `app.js`. */
import { copyFileSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { build } from 'vite';

const source = fileURLToPath(new URL('..', import.meta.url));
const page = join(source, '..');
const modules = join(source, 'node_modules');

/** The packages whose code or files are in what was built. */
const packages = new Set();
const note = {
  name: 'note-packages',
  generateBundle(_, bundle) {
    for (const id of Object.values(bundle).flatMap((file) => file.moduleIds ?? [])) {
      const [, inside] = id.split('?')[0].split(`${sep}node_modules${sep}`);
      if (inside) packages.add(inside.split(sep).slice(0, inside.startsWith('@') ? 2 : 1).join('/'));
    }
  },
};

const script = (entry, file, name, plugins = []) =>
  build({
    configFile: false,
    root: source,
    publicDir: false,
    // Vite warns that the folder of the page holds the sources. Nothing in it is emptied.
    logLevel: 'error',
    define: { 'process.env.NODE_ENV': JSON.stringify('production') },
    plugins: [...plugins, note],
    build: {
      outDir: page,
      emptyOutDir: false,
      target: 'es2022',
      cssTarget: ['chrome123', 'edge123', 'firefox128', 'safari17.5'],
      reportCompressedSize: false,
      chunkSizeWarningLimit: 4000,
      lib: { entry: join(source, entry), formats: ['iife'], name, fileName: () => file, cssFileName: 'app' },
    },
  });

/** Copies the font files of a package of Fontsource, and gives the rules that name them. */
function font(name) {
  const folder = join(modules, '@fontsource', name);
  const rules = readFileSync(join(folder, '400.css'), 'utf8').match(/@font-face \{.*?\n\}/gs);
  packages.add(`@fontsource/${name}`);
  return rules.map((rule) => {
    const file = /files\/([^)]+\.woff2)/.exec(rule)[1];
    copyFileSync(join(folder, 'files', file), join(page, 'fonts', file));
    return rule.replace(/src: [^;]+;/, `src: url(fonts/${file}) format('woff2');`);
  }).join('\n\n');
}

function licences() {
  const texts = [...packages].sort().map((name) => {
    const folder = join(modules, name);
    const { version, license } = JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8'));
    const files = readdirSync(folder).filter((file) => /^(licen[sc]e|copying|notice)/i.test(file));
    if (!files.length) throw new Error(`${name} has no licence file (${license})`);
    return [`${name} ${version} (${license})`, ...files.map((file) => readFileSync(join(folder, file), 'utf8').trim())].join('\n\n');
  });
  const head = 'The Cat on the Scales ships code and fonts of these packages, under these licences. The rest of it is under the MIT ' +
    'License, like this website.';
  writeFileSync(join(page, 'THIRD-PARTY.txt'), `${[head, ...texts].join(`\n\n${'-'.repeat(78)}\n\n`)}\n`);
}

await script('src/main.tsx', 'app.js', 'catApp', [react()]);
await script('src/jewel/script.ts', 'jewel.js', 'catJewel');
await script('src/words/en.ts', 'words.en.js', 'catWords');
rmSync(join(page, 'fonts'), { recursive: true, force: true });
mkdirSync(join(page, 'fonts'));
writeFileSync(join(page, 'fonts.css'), `${['jersey-10', 'jersey-20'].map(font).join('\n\n')}\n`);
licences();
console.log(`built, with ${[...packages].sort().join(', ')}`);
