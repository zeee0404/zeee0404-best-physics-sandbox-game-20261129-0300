// main.ts — the hand-in program for Rubble Yard (Node 22, stdlib only).
// It copies this repository's game/ and screenshots/ into the output
// directory and writes dossier.json there, the summary the judge reads.
// The grader runs it twice and both runs must write identical bytes, so
// it does nothing time- or order-dependent: plain copies, then one
// deterministic dossier build from the vendored make.fun library.
//
// Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';
import type { DossierCaps } from './vendor/makefun-game.ts';

const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's own caps, as the kit documents them: the dossier text is
// capped at 160 KiB, at most 4 screenshots of 256 KiB each, game/ holds at
// most 993 files and directories totalling 48 MiB, and no path under game/
// may exceed 1000 bytes. buildDossier enforces all of these and refuses
// loudly if the entry breaks one, so a local run is where you read that.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function handIn(): void {
  mkdirSync(outputDir, { recursive: true });
  // A re-run must not leave files from an earlier hand-in behind: the
  // grader compares the two runs byte for byte, so start each from a
  // clean game/ and screenshots/ inside the output directory.
  rmSync(join(outputDir, 'game'), { recursive: true, force: true });
  rmSync(join(outputDir, 'screenshots'), { recursive: true, force: true });
  cpSync(join(repoRoot, 'game'), join(outputDir, 'game'), { recursive: true });
  const shots = join(repoRoot, 'screenshots');
  if (existsSync(shots)) {
    cpSync(shots, join(outputDir, 'screenshots'), { recursive: true });
  }
  const dossier = buildDossier(outputDir, caps);
  writeFileSync(join(outputDir, 'dossier.json'), dossier);
  const bytes = statSync(join(outputDir, 'dossier.json')).size;
  console.log(`main.ts: handed in game/ + screenshots/ + dossier.json (${bytes} bytes) to ${outputDir}`);
}

try {
  handIn();
} catch (err) {
  if (err instanceof DossierError) {
    console.error(`main.ts: no dossier.json written: ${err.message}`);
    process.exitCode = 1;
  } else {
    throw err;
  }
}
