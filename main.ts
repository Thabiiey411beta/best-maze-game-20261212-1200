// main.ts — Lantern Labyrinth entry point for the make.fun maze competition.
//
// Copies the static game and its screenshots into the output directory
// (MAKEFUN_OUTPUT_DIR, else /output), then writes dossier.json describing
// exactly what was copied, using the kit's own buildDossier so the dossier
// always matches the files. Deterministic: sorted copies, canonical JSON,
// no timestamps — running it twice produces byte-identical output.

import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here = dirname(fileURLToPath(import.meta.url));
const outDir: string = process.env.MAKEFUN_OUTPUT_DIR || '/output';

mkdirSync(outDir, { recursive: true });

// Clear anything a previous run left, so stale files can never leak in.
for (const name of ['game', 'screenshots', 'dossier.json']) {
  rmSync(join(outDir, name), { recursive: true, force: true });
}

cpSync(join(here, 'game'), join(outDir, 'game'), { recursive: true });
cpSync(join(here, 'screenshots'), join(outDir, 'screenshots'), { recursive: true });

const dossier: Uint8Array = buildDossier(outDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 48 * 1024 * 1024,
  game_path_max_bytes: 1000,
});
writeFileSync(join(outDir, 'dossier.json'), dossier);

console.log(`Lantern Labyrinth: game + screenshots copied to ${outDir}, dossier.json ${dossier.length} bytes`);
