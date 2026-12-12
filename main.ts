// Hand-in program for the make.fun maze game bounty.
//
// Copies the playable game and its screenshots from this repository into the
// output directory and writes dossier.json with the kit's buildDossier, so
// the sealed gate can rebuild the dossier byte for byte. Deterministic: the
// same repository always writes the same bytes.

import { cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here = dirname(fileURLToPath(import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

// The caps this competition's gate names: 160 KiB of source text, at most 4
// screenshots of 256 KiB, game/ within 993 entries and 48 MiB.
const CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 48 * 1024 * 1024,
  game_path_max_bytes: 1000,
};

function copyTree(name: string): void {
  cpSync(join(here, name), join(outputDir, name), { recursive: true });
}

function main(): void {
  mkdirSync(outputDir, { recursive: true });
  copyTree('game');
  copyTree('screenshots');
  const dossier = buildDossier(here, CAPS);
  writeFileSync(join(outputDir, 'dossier.json'), dossier);
  console.log('Lantern Labyrinth handed in: game/, screenshots/ and dossier.json (' + dossier.length + ' bytes)');
}

main();
