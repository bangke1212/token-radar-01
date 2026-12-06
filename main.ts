// Token Radar: the data pipeline for the make.fun token-radar-01 entry.
//
// Run it with Node 22 or newer, standard library only, no install step:
//
//   node main.ts --input <snapshot.json | directory holding snapshot.json>
//
// It reads the frozen DefiLlama snapshot the grader mounts at /input
// (pass --input to point at a copy elsewhere), scores every pre-token
// protocol with the model in lib/model.ts, and writes the ranked board,
// the dashboard dataset, and the entry dossier into the output directory:
//
//   board.json     the ranked board: {"rows": [...]} (178 rows)
//   data.js        the same board slimmed down as window.RADAR for the page
//   dashboard/     a copy of this repository's static dashboard
//   screenshots/   a copy of the three screenshots the dossier embeds
//   dossier.json   the summary the judge reads, built by vendor/makefun-board.ts
//
// The output directory is MAKEFUN_OUTPUT_DIR when set, else /output, else
// --output when passed. Outside the grader's container, point it somewhere
// local to regenerate the repository's own copies:
//
//   MAKEFUN_OUTPUT_DIR=. node main.ts --input ../input/snapshot.json
//
// The dashboard itself never fetches anything: it reads data.js beside it.
// The run is deterministic: the same snapshot and the same code write the
// same bytes, so a second run can be diffed against the first.

import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assembleDashboard, checkBoard, decodeSnapshot, renderDataScript } from './lib/model.ts';
import { buildDossier } from './vendor/makefun-board.ts';

const root = fileURLToPath(new URL('./', import.meta.url));

/** The dossier builder's own caps: the text cap shapes the bytes, the rest refuse. */
const DOSSIER_TEXT_CAP = 65_536;
const SHOT_LIMITS = { max: 4, max_bytes: 524_288 };
const PLAIN_IMAGE_NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;

/** Fail with a message on stderr and the given exit code. */
function fail(message: string, code: number): never {
  process.stderr.write(`token radar: ${message}\n`);
  process.exit(code);
}

/** The value after `--name <value>` or `--name=<value>`, else `fallback`. */
function flagValue(name: string, fallback: string): string {
  const argv = process.argv;
  const at = argv.indexOf(`--${name}`);
  if (at >= 0 && at + 1 < argv.length) return argv[at + 1]!;
  const joined = argv.find((a) => a.startsWith(`--${name}=`));
  return joined === undefined ? fallback : joined.slice(name.length + 3);
}

/** The snapshot file: --input names the file itself, or a directory holding snapshot.json. */
function snapshotPath(): string {
  const given = flagValue('input', '/input');
  return given.endsWith('.json') ? given : join(given, 'snapshot.json');
}

/** Where the run writes: --output wins, then MAKEFUN_OUTPUT_DIR, then /output. */
function outputDir(): string {
  return flagValue('output', process.env.MAKEFUN_OUTPUT_DIR ?? '/output');
}

/** Copy a directory's regular files into `to`, skipping names that start with a dot. */
function copyDir(from: string, to: string): string[] {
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

function run(): void {
  const inputFile = snapshotPath();
  if (!existsSync(inputFile)) {
    fail(`no snapshot at ${inputFile}: pass --input <snapshot.json | directory> or mount the sealed /input`, 2);
  }
  const out = outputDir();

  const snapshot = decodeSnapshot(readFileSync(inputFile, 'utf8'));
  const { board, bundle } = assembleDashboard(snapshot);
  const problem = checkBoard(board, snapshot);
  if (problem !== null) {
    fail(`the model wrote a board the gate refuses: ${problem}`, 1);
  }

  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, 'board.json'), `${JSON.stringify({ rows: board })}\n`);
  writeFileSync(join(out, 'data.js'), renderDataScript(bundle));

  copyDir(join(root, 'dashboard'), join(out, 'dashboard'));
  const shots = copyDir(join(root, 'screenshots'), join(out, 'screenshots'));
  if (shots.length < 3) {
    fail(`screenshots/ holds ${shots.length} image${shots.length === 1 ? '' : 's'}: hand in 3, the board, a detail view and a filtered view`, 1);
  }
  for (const name of shots) {
    if (!PLAIN_IMAGE_NAME.test(name)) {
      fail(`screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters`, 1);
    }
  }

  // The dossier goes last: the builder rebuilds it from this output directory and compares bytes.
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, { text_max_bytes: DOSSIER_TEXT_CAP, screenshots: SHOT_LIMITS, dashboard: { max_files: 400, max_bytes: 4_194_304 } }));

  process.stdout.write(
    `token radar: ${snapshot.protocols.length} protocols, ${snapshot.watchlist.length} on the watchlist, ${board.length} rows scored (${bundle.early_size} early, ${bundle.live_size} live set aside)\n` +
      `token radar: wrote ${join(out, 'board.json')}, ${join(out, 'data.js')}, ${join(out, 'dashboard')} (3 files), ${join(out, 'screenshots')} (${shots.length} images) and ${join(out, 'dossier.json')}\n`,
  );
}

run();
