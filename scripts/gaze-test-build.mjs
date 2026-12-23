/**
 * Testovací build pro tests/gaze.spec.ts (v CI před Playwrightem, nenasazuje se):
 *   1. vygeneruje 50 × 2 malé PNG místo renderu z Unrealu (první z dvojice je šedý, zahodí ho --step 2),
 *   2. pustí na ně skutečný scripts/build-gaze.mjs,
 *   3. sestaví web se zkušební stránkou /lab/gaze/{atlas,static}/ do .astro/gaze-test/dist.
 * Barva snímku nese jeho polohu v mřížce: R = 20 + 25 × sloupec, G = 20 + 45 × řádek,
 * B = 60 (pohled) nebo 200 (mrknutí) – test tak pozná, co je opravdu na canvasu.
 */
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'astro';
import sharp from 'sharp';

const root = fileURLToPath(new URL('..', import.meta.url));
const work = join(root, '.astro', 'gaze-test');
const png = join(work, 'png');
const publicDir = join(work, 'public');
const COLS = 9;
const ROWS = 5;
const BLINKS = 5;

rmSync(work, { recursive: true, force: true });
mkdirSync(png, { recursive: true });
cpSync(join(root, 'public'), publicDir, { recursive: true, filter: (p) => !/[\\/]public[\\/]gaze([\\/]|$)/.test(p) });

await Promise.all(
  Array.from({ length: 2 * (COLS * ROWS + BLINKS) }, (_, n) => {
    const i = Math.floor(n / 2);
    const blink = i >= COLS * ROWS;
    const background = n % 2 === 0 ? { r: 128, g: 128, b: 128 } : { r: 20 + 25 * (i % COLS), g: 20 + 45 * (blink ? 2 : Math.floor(i / COLS)), b: blink ? 200 : 60 };
    return sharp({ create: { width: 448, height: 560, channels: 3, background } })
      .png()
      .toFile(join(png, `gaze.${String(n).padStart(4, '0')}.png`));
  }),
);
execFileSync(process.execPath, [join(root, 'scripts', 'build-gaze.mjs'), png, '--step', '2', '--out', join(publicDir, 'gaze')], { stdio: 'inherit' });

process.env.GAZE_PUBLIC_DIR = publicDir;
await build({
  root,
  publicDir,
  outDir: join(work, 'dist'),
  logLevel: 'warn',
  integrations: [
    {
      name: 'gaze-test',
      hooks: {
        'astro:config:setup': ({ injectRoute }) =>
          injectRoute({ pattern: '/lab/gaze/[variant]', entrypoint: new URL('../tests/fixtures/gaze.astro', import.meta.url) }),
      },
    },
  ],
});
console.log('testovací build portrétu: .astro/gaze-test/dist');
