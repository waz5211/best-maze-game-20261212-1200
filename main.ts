// main.ts — Emberwick hand-in program (Node 22, standard library only).
// Copies game/ and screenshots/ from this repository into the output
// directory (/output in the grader, MAKEFUN_OUTPUT_DIR elsewhere) and
// writes dossier.json with the kit's buildDossier, byte for byte.
// The copy is sorted and content-only, so two runs write identical bytes.

import { cpSync, mkdirSync, rmSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier } from "./vendor/makefun-game.ts";

const repoRoot = dirname(fileURLToPath(import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";

function handInTree(name: string): void {
  const source = join(repoRoot, name);
  const destination = join(outputDir, name);
  if (!existsSync(source)) {
    throw new Error(`missing ${name}/ in repository`);
  }
  rmSync(destination, { recursive: true, force: true });
  cpSync(source, destination, { recursive: true });
}

mkdirSync(outputDir, { recursive: true });
handInTree("game");
handInTree("screenshots");

const dossier = buildDossier(outputDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
});
writeFileSync(join(outputDir, "dossier.json"), dossier);
console.log("Emberwick handed in: game/, screenshots/ and dossier.json written.");
// The keeper leaves the hedge exactly as charted: no timestamps, no randomness.
