// Token Radar entry (Node 22, standard library only).
//
// Reads the sealed snapshot, scores every rankable pre-token protocol with
// the median-ratio model in lib/model.ts, writes the ranked board to
// /output/board.json, writes the dashboard's data to /output/data.js,
// copies dashboard/ and screenshots/ to /output, and writes
// /output/dossier.json with buildDossier from vendor/makefun-board.ts.
//
// Run locally:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input ../input/snapshot.json
// In the grader the snapshot is at /input/snapshot.json and output at /output.

import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { boardIssue, buildRadar, dataScript, parseSnapshot } from './lib/model.ts';
import { buildDossier } from './vendor/makefun-board.ts';
import type { DossierCaps } from './vendor/makefun-board.ts';

const here = fileURLToPath(new URL('.', import.meta.url));

/** Caps the scorer holds, copied from the kit's gate: the text cap shapes
 *  the dossier, the screenshot caps refuse, and the dossier cap refuses. */
const TEXT_MAX_BYTES = 65_536;
const SCREENSHOT_CAPS = { max: 4, max_bytes: 524_288 };
const DOSSIER_GATE_MAX_BYTES = 1_572_864;
const SCREENSHOT_PIXELS = { max_long_side: 1440, min_short_side: 800 };
const IMAGE_NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;

function arg(name: string, fallback: string): string {
  const at = process.argv.indexOf(`--${name}`);
  if (at >= 0 && at + 1 < process.argv.length) return process.argv[at + 1]!;
  const withEquals = process.argv.find((a) => a.startsWith(`--${name}=`));
  return withEquals === undefined ? fallback : withEquals.slice(name.length + 3);
}

const inputArg = arg('input', '/input');
const inputFile = inputArg.endsWith('.json') ? inputArg : join(inputArg, 'snapshot.json');
if (!existsSync(inputFile)) {
  process.stderr.write(`token radar: no snapshot at ${inputFile}: pass --input <snapshot.json|directory>\n`);
  process.exit(2);
}
const out = arg('output', process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

const snapshot = parseSnapshot(readFileSync(inputFile, 'utf8'));
const { board, radar } = buildRadar(snapshot);
const issue = boardIssue(board, snapshot);
if (issue !== null) {
  process.stderr.write(`token radar: the model wrote a board the gate refuses: ${issue}\n`);
  process.exit(1);
}

mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'board.json'), `${JSON.stringify({ rows: board })}\n`);
writeFileSync(join(out, 'data.js'), dataScript(radar));

function copyFiles(from: string, to: string): string[] {
  if (!existsSync(from)) return [];
  mkdirSync(to, { recursive: true });
  const copied: string[] = [];
  for (const name of readdirSync(from)) {
    if (name.startsWith('.')) continue;
    const path = join(from, name);
    if (!statSync(path).isFile()) continue;
    copyFileSync(path, join(to, name));
    copied.push(name);
  }
  return copied;
}

copyFiles(join(here, 'dashboard'), join(out, 'dashboard'));
const shots = copyFiles(join(here, 'screenshots'), join(out, 'screenshots'));
if (shots.length < 3) {
  process.stderr.write(`token radar: screenshots/ holds ${shots.length} images: hand in 3, the board, a detail view and a filtered view\n`);
  process.exit(1);
}
for (const name of shots) {
  if (!IMAGE_NAME.test(name)) {
    process.stderr.write(`token radar: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters\n`);
    process.exit(1);
  }
}

const caps: DossierCaps = {
  text_max_bytes: TEXT_MAX_BYTES,
  screenshots: SCREENSHOT_CAPS,
  dashboard: { max_files: 400, max_bytes: 4_194_304 },
};
try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
} catch (err) {
  process.stderr.write(`token radar: no dossier.json written: ${err instanceof Error ? err.message : String(err)}\n`);
  process.exit(1);
}

// The scorer also refuses a dossier over its byte cap and a screenshot past
// its pixel limits, which buildDossier does not check: name them here.
const refusals: string[] = [];
const dossierBytes = statSync(join(out, 'dossier.json')).size;
if (dossierBytes > DOSSIER_GATE_MAX_BYTES) {
  refusals.push(`dossier.json is ${dossierBytes} bytes (max ${DOSSIER_GATE_MAX_BYTES})`);
}
for (const name of [...shots].sort()) {
  const size = pngSize(readFileSync(join(out, 'screenshots', name)));
  if (size === null) {
    refusals.push(`screenshots/${name} has no readable pixel size`);
    continue;
  }
  const long = Math.max(size.width, size.height);
  const short = Math.min(size.width, size.height);
  if (long > SCREENSHOT_PIXELS.max_long_side) refusals.push(`screenshots/${name} is ${size.width}x${size.height}: long side over ${SCREENSHOT_PIXELS.max_long_side}`);
  if (short < SCREENSHOT_PIXELS.min_short_side) refusals.push(`screenshots/${name} is ${size.width}x${size.height}: short side under ${SCREENSHOT_PIXELS.min_short_side}`);
}
if (refusals.length > 0) {
  process.stderr.write(`token radar: wrote dossier.json, but the scorer refuses this entry:\n  ${refusals.join('\n  ')}\n`);
  process.exit(1);
}

process.stdout.write(
  `token radar: ${snapshot.protocols.length} protocols, ${snapshot.watchlist.length} on the watchlist, ${board.length} rows scored (${radar.early_size} early, ${radar.live_size} live set aside)\n` +
    `token radar: wrote ${join(out, 'board.json')}, ${join(out, 'data.js')}, ${join(out, 'dashboard')} and ${join(out, 'dossier.json')} (${shots.length} screenshots)\n`,
);

/** A PNG's width and height from its IHDR, or null when it is not a PNG. */
function pngSize(b: Uint8Array): { width: number; height: number } | null {
  const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (b.length < 24 || !png.every((v, i) => b[i] === v)) return null;
  const u32 = (at: number): number => ((b[at]! << 24) | (b[at + 1]! << 16) | (b[at + 2]! << 8) | b[at + 3]!) >>> 0;
  return { width: u32(16), height: u32(20) };
}
