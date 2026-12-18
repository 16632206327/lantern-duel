// Lantern Duel — hand-in program for the make.fun bounty
// "Make the best card game" (36 cards, 4 suits, 3 modes, 5 rivals).
//
// Copies the playable game and its screenshots into the output directory
// and writes dossier.json next to them using the kit's own library, so the
// gate can rebuild the same dossier byte for byte.
//
// Run it the way the grader does:
//   node main.ts                      (writes to /output)
//   MAKEFUN_OUTPUT_DIR=out node main.ts   (writes to ./out, for local checks)

import { cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { buildDossier } from './vendor/makefun-game.ts';

// The repository root is wherever this file lives, never the caller's cwd:
// the grader may launch us from anywhere.
const repoRoot = dirname(fileURLToPath(import.meta.url));

// /output is the grader's writable mount; MAKEFUN_OUTPUT_DIR overrides it
// for local runs so a developer never needs root to test the hand-in.
const outputDir = resolve(process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

// The two trees the entry ships: the static game itself and the real
// screenshots of it. Everything else in the repo is for humans.
const shippedTrees = ['game', 'screenshots'] as const;

function copyTree(name: string): void {
  const from = join(repoRoot, name);
  const to = join(outputDir, name);
  // recursive + force makes reruns idempotent: the grader runs this program
  // twice and both runs must leave identical bytes behind.
  cpSync(from, to, { recursive: true, force: true });
}

function main(): void {
  mkdirSync(outputDir, { recursive: true });

  for (const tree of shippedTrees) {
    copyTree(tree);
  }

  // Caps mirror the bounty brief: at most 4 screenshots, each at most
  // 256 KiB, and a generous ceiling for the dossier text itself.
  const dossier = buildDossier(repoRoot, {
    text_max_bytes: 4 * 1024 * 1024,
    screenshots: { max: 4, max_bytes: 256 * 1024 },
    game_max_files: 993,
    game_max_bytes: 48 * 1024 * 1024,
    game_path_max_bytes: 1000,
  });

  writeFileSync(join(outputDir, 'dossier.json'), dossier);
  console.log(`dossier.json written (${dossier.byteLength} bytes) to ${outputDir}`);
}

main();
