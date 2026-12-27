#!/usr/bin/env node
/* Checks pages against the TEDx rules that a script can see.
   Usage: node check-tedx.mjs <file or folder> [--home path/to/index.html]
   Exit code 1 means that something must be fixed. It cannot see images, so still read
   references/tedx-rules.md and go through its final check. */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, extname } from 'node:path';
import process from 'node:process';
import console from 'node:console';

const args = process.argv.slice(2);
const at = args.indexOf('--home');
const home = at >= 0 ? args.splice(at, 2)[1] : null;
const TYPES = new Set(['.html', '.htm', '.md', '.mdx', '.js', '.jsx', '.ts', '.tsx', '.vue', '.svelte', '.astro', '.txt']);
const SKIP = new Set(['node_modules', 'dist', 'build', 'tedx-stage', 'vendor', 'AGENTS.md', 'GEMINI.md', 'CLAUDE.md']);
const LICENCE = 'This independent TEDx event is operated under license from TED.';

const LINES = [
  [/\bTEDx\s?(ADMU|Ateneo(?!deManilaU))\w*/, 'Write the event name in full, as "TEDxAteneodeManilaU".'],
  [/\bTEDx\s+AteneodeManilaU/, 'The event name is one word, so remove the space after "TEDx".'],
  [/\b(TEDX|TedX|Tedx)(?=[A-Z\s])/, 'Write "TEDx" with TED in capitals and a lowercase x.'],
  [/\bTED\s+(is\s+)?(coming|comes)\s+to\b/i, 'Never suggest that TED itself is coming.'],
  [/\b(our|a|the) TED (event|conference)\b(?!\.? ?(The|provides))/i, 'This is a TEDx event, not a TED event.', /independently organized/i],
  [/\b(crowdfund\w*|kickstarter|indiegogo|gofundme)\b/i, 'TED does not allow crowdfunding.'],
  [/\p{Extended_Pictographic}/u, 'Remove the emoji.', /[©®™]/],
  [/font-?awesome|heroicons|material-(icons|symbols)|bootstrap-icons|react-icons|@tabler\/icons|phosphor-icons|@phosphor|ionicons|class(Name)?=["'][^"']*\b(fa[srb]?|fa-(solid|regular|light|brands)) fa-/i, 'Use the SVG library in place of another icon set.'],
  [/[\u2013\u2014]/, 'Replace the dash with a comma, a colon or a new sentence.'],
];
const CUT = /object-fit\s*:\s*cover|clip-path\s*:|mask(-image)?\s*:|background-size\s*:\s*cover|\/\s*cover|object-(cover|none)\b|rounded-full|border-radius\s*:\s*(50%|9{3,}px)/i;
const LOGO = /tedx-logo|--tx-logo|tx-logo/i;
const text = (s) => s.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<!--[\s\S]*?-->/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ');
const problems = [];

function walk(path) {
  if (statSync(path).isDirectory()) return readdirSync(path).filter((n) => !SKIP.has(n) && !n.startsWith('.')).flatMap((n) => walk(join(path, n)));
  return TYPES.has(extname(path)) ? [path] : [];
}

for (const file of args.flatMap(walk)) {
  const src = readFileSync(file, 'utf8');
  src.split('\n').forEach((line, i) => {
    for (const [rule, why, unless] of LINES) if (rule.test(line) && !(unless && unless.test(line))) problems.push(`${file}:${i + 1}  ${why}`);
  });
  for (const tag of src.match(/<(img|Image)\b[^>]*>/g) || []) if (LOGO.test(tag) && CUT.test(tag)) problems.push(`${file}  Show the complete logo, because this crops or masks it: ${tag.slice(0, 90)}`);
  for (const block of (src.match(/[^{}]*\{[^{}]*\}/g) || []).map((b) => b.replace(/^[\s\S]*<style[^>]*>/i, ''))) if (LOGO.test(block) && CUT.test(block.replace(/^[^{]*/, ''))) problems.push(`${file}  Show the complete logo, because this style crops or masks it: ${block.trim().replace(/\s+/g, ' ').slice(0, 90)}`);
  if (/\.html?$/.test(file) && /<html/i.test(src) && !text(src).includes(LICENCE)) problems.push(`${file}  Add the licence line: "${LICENCE}"`);
}

if (home) {
  const src = readFileSync(home, 'utf8'), words = text(src);
  if (!/href=["']https?:\/\/(www\.)?ted\.com\/tedx["'/?#]/i.test(src)) problems.push(`${home}  Add a visible link to https://www.ted.com/tedx.`);
  if (!/What is TEDx\?/i.test(words)) problems.push(`${home}  Add the "What is TEDx?" text from the Site footer.`);
  if (!/x\s*=\s*independently organized TED event/i.test(words)) problems.push(`${home}  Include "x = independently organized TED event" in the text.`);
  if (!words.includes(LICENCE)) problems.push(`${home}  Add the licence line: "${LICENCE}"`);
  for (const tag of src.match(/<img\b[^>]*>/gi) || []) if (/sponsor|partner/i.test(tag)) problems.push(`${home}  Move this sponsor image to the sponsors page: ${tag.slice(0, 90)}`);
  if (/class=["'][^"']*\btx-sponsors\b/.test(src)) problems.push(`${home}  Move the sponsor list to the sponsors page, because sponsors never appear on the homepage.`);
  if (/\b(sponsored|supported|presented|powered) by\b/i.test(words)) problems.push(`${home}  Remove the sponsor credit, because sponsors never appear on the homepage.`);
}

if (!args.length && !home) { console.log('Usage: node check-tedx.mjs <file or folder> [--home index.html]'); process.exit(2); }
const list = [...new Set(problems)];
if (list.length) { console.log(list.join('\n')); console.log(`\n${list.length} to fix.`); process.exit(1); }
console.log('No problems found by the script. Now go through the final check in references/tedx-rules.md.');
