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

function ensureChildrenReadable(parentDir: string): void {
  for (const entry of readdirSync(parentDir)) {
    const childPath = join(parentDir, entry);
    const stat = lstatSync(childPath);
    if (stat.isDirectory()) {
      chmodSync(childPath, 0o755);
      ensureChildrenReadable(childPath);
    } else if (stat.isFile()) {
      chmodSync(childPath, 0o644);
    }
  }
}

mkdirSync(outDir, { recursive: true });
cpSync(join(rootDir, 'game'), join(outDir, 'game'), { recursive: true });
mkdirSync(join(outDir, 'screenshots'), { recursive: true });
if (existsSync(join(rootDir, 'screenshots'))) {
  cpSync(join(rootDir, 'screenshots'), join(outDir, 'screenshots'), { recursive: true });
}

const dossierBytes = buildDossier(outDir, dossierCaps);
writeFileSync(join(outDir, 'dossier.json'), dossierBytes, { mode: 0o644 });
ensureChildrenReadable(outDir);
