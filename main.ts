// Entrypoint for make.fun program/v1 (Node 22 standard library only).
// Copies game/ and screenshots/ into /output (or MAKEFUN_OUTPUT_DIR locally), sets world-readable
// permissions for the grader user, and writes /output/dossier.json via vendor/makefun-game.ts.

import { chmodSync, cpSync, existsSync, lstatSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, type DossierCaps } from './vendor/makefun-game.ts';

const rootDir = fileURLToPath(new URL('.', import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const dossierCaps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function ensureWorldReadable(targetPath: string): void {
  const stat = lstatSync(targetPath);
  if (stat.isDirectory()) {
    chmodSync(targetPath, 0o755);
    for (const entry of readdirSync(targetPath)) {
      ensureWorldReadable(join(targetPath, entry));
    }
  } else if (stat.isFile()) {
    chmodSync(targetPath, 0o644);
  }
}

mkdirSync(outDir, { recursive: true, mode: 0o755 });
cpSync(join(rootDir, 'game'), join(outDir, 'game'), { recursive: true });
mkdirSync(join(outDir, 'screenshots'), { recursive: true, mode: 0o755 });
if (existsSync(join(rootDir, 'screenshots'))) {
  cpSync(join(rootDir, 'screenshots'), join(outDir, 'screenshots'), { recursive: true });
}

const dossierBytes = buildDossier(outDir, dossierCaps);
writeFileSync(join(outDir, 'dossier.json'), dossierBytes, { mode: 0o644 });
ensureWorldReadable(outDir);
