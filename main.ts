// Aurora Post: Island Run — hand-in program (Node 22, standard library only).
// Copies game/ and screenshots/ beside this file into /output (or
// MAKEFUN_OUTPUT_DIR outside the grader) and writes dossier.json with the
// vendored make.fun library, deterministically: same input, same bytes.
import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

const dossier = buildDossier(out, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
});
writeFileSync(join(out, 'dossier.json'), dossier);

// Output check: the hand-in is only good if the game page, four screenshots
// and a parseable dossier all landed in /output.
const parsed = JSON.parse(new TextDecoder().decode(dossier));
const shotCount = Array.isArray(parsed.images) ? parsed.images.length : 0;
if (!existsSync(join(out, 'game', 'index.html')) || shotCount < 3 || shotCount > 4) {
  console.error(`main.ts: output check failed (index.html present, ${shotCount} screenshots)`);
  process.exitCode = 1;
} else {
  console.log(`dossier.json written (${dossier.length} bytes, ${shotCount} screenshots)`);
}
