// Lumen Harvest hand-in (Node 22, standard library only).
//
// The game is this directory's game/ folder: plain static files a desktop browser loads
// offline. This program copies game/ and screenshots/ from beside itself to the output
// directory and writes dossier.json there with the vendored make.fun library, which is
// the summary the judge reads. The grader runs it twice in a sandbox with a read-only
// repository and no network; both runs must write the same bytes, and they do: the copy
// is verbatim and buildDossier is a pure function of the copied files.
//
// Locally:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Play it:  node serve.ts   (then open http://localhost:8080)

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's caps for this bounty: dossier text 160 KiB, at most 4 screenshots of
// 256 KiB, game/ at most 993 entries and 48 MiB, no path under game/ over 1000 bytes.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  // buildDossier stops at its first refusal; name the likely culprits so a local run
  // shows what to fix before submitting.
  console.error(`main.ts: no dossier.json written: ${err.message}`);
  for (const line of likelyCulprits(out)) console.error(`  ${line}`);
  process.exitCode = 1;
}

/** The files most likely to be over a cap: screenshot sizes and the game tree totals. */
function likelyCulprits(dir: string): string[] {
  const lines: string[] = [];
  const shotsDir = join(dir, 'screenshots');
  if (existsSync(shotsDir)) {
    for (const name of readdirSync(shotsDir).sort()) {
      if (name.startsWith('.')) continue;
      const bytes = statSync(join(shotsDir, name)).size;
      if (bytes > caps.screenshots!.max_bytes) {
        lines.push(`screenshots/${name} is ${bytes} bytes (max ${caps.screenshots!.max_bytes})`);
      }
    }
  }
  let entries = 0;
  let bytes = 0;
  const walk = (rel: string): void => {
    for (const entry of readdirSync(join(dir, 'game', rel), { withFileTypes: true })) {
      entries += 1;
      const path = rel === '' ? entry.name : `${rel}/${entry.name}`;
      if (entry.isDirectory()) walk(path);
      else if (entry.isFile()) bytes += statSync(join(dir, 'game', path)).size;
    }
  };
  walk('');
  if (entries > caps.game_max_files!) lines.push(`game/ has ${entries} entries (max ${caps.game_max_files})`);
  if (bytes > caps.game_max_bytes!) lines.push(`game/ files total ${bytes} bytes (max ${caps.game_max_bytes})`);
  return lines;
}
