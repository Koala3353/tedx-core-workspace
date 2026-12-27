/* Writes the smaller files next to stage.css and stage.js in the skill's assets folder:
   core, forms and scenes, plus a minified copy of each and of the full files. */
import { readFileSync, writeFileSync, readdirSync, realpathSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const book = dirname(dirname(realpathSync(fileURLToPath(import.meta.url))));
const app = [join(book, '..'), join(book, '../app')].find((d) => readdirSync(d).includes('package.json'));
const vite = createRequire(realpathSync(join(app, 'node_modules/vite/package.json')));
const { minifySync } = await import(pathToFileURL(vite.resolve('rolldown/utils')).href);
const { transform } = vite('lightningcss');
const parts = join(book, 'project/components/_parts'), out = join(book, 'ai-kit/tedx-stage/assets');
const GROUPS = {
  core: ['event', 'footer', 'loader', 'loading', 'overlays', 'photos', 'site', 'tones', 'zz-modes'],
  forms: ['answers', 'inputs', 'pickers', 'validate', 'wheel', 'zz-modes'],
  scenes: ['finale', 'scenes'],
};
const known = new Set(Object.values(GROUPS).flat());
for (const f of readdirSync(parts)) if (!known.has(f.replace(/\.\w+$/, ''))) throw new Error(`split.mjs: put ${f} in a group`);
const version = readFileSync(join(book, 'project/VERSION'), 'utf8').trim(), sizes = [];
for (const ext of ['css', 'js']) {
  const full = readFileSync(join(out, `stage.${ext}`), 'utf8');
  const read = (n) => { try { return readFileSync(join(parts, `${n}.${ext}`), 'utf8'); } catch { return ''; } };
  /* The base is everything in the full file before the first fragment, with the logo paths already set. */
  const first = readdirSync(parts).filter((f) => f.endsWith('.' + ext)).sort()[0];
  const base = full.slice(0, full.indexOf('\n' + readFileSync(join(parts, first), 'utf8')));
  if (base.length < 5000) throw new Error('split.mjs: the base could not be found');
  const files = { stage: full };
  for (const [g, list] of Object.entries(GROUPS)) files[g] = (g === 'core' ? base : '') + list.map(read).filter(Boolean).join('\n');
  for (const [name, code] of Object.entries(files)) {
    if (name !== 'stage') writeFileSync(join(out, `${name}.${ext}`), code);
    let min;
    if (ext === 'css') min = transform({ filename: name, code: Buffer.from(code), minify: true }).code.toString();
    else { const r = minifySync(`${name}.js`, code); if (r.errors?.length) throw new Error(JSON.stringify(r.errors)); min = r.code; }
    writeFileSync(join(out, `${name}.min.${ext}`), `/* TEDxAteneodeManilaU Stage ${version} */\n${min}`);
    sizes.push(`${name}.${ext} ${Math.round(code.length / 1024)} -> ${Math.round(min.length / 1024)} kB`);
  }
}
console.log(sizes.join(', '));
