/**
 * Testovací build pro tests/twin-model.spec.ts (v CI před Playwrightem, nenasazuje se):
 *   1. z náhradní hlavy (src/three/twin/proxy.ts) vyrobí GLB a zmenší ho stejnou kompresí,
 *      jakou popisuje docs/dvojnik.md (Meshopt),
 *   2. pustí na něj skutečný scripts/check-twin.mjs,
 *   3. sestaví web, jako by v public/models/ ležel hotový twin.glb, do .astro/twin-test/dist.
 */
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NodeIO } from '@gltf-transform/core';
import { EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions';
import { meshopt } from '@gltf-transform/functions';
import { build } from 'astro';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { createProxyHead } from '../src/three/twin/proxy.ts';

const root = fileURLToPath(new URL('..', import.meta.url));
const work = join(root, '.astro', 'twin-test');
const publicDir = join(work, 'public');
rmSync(work, { recursive: true, force: true });
mkdirSync(work, { recursive: true });
cpSync(join(root, 'public'), publicDir, { recursive: true });
mkdirSync(join(publicDir, 'models'), { recursive: true });

// exportér three.js čte Blob přes FileReader z prohlížeče, Node ho nemá
globalThis.FileReader ??= class {
  readAsArrayBuffer(blob) {
    blob.arrayBuffer().then((result) => {
      this.result = result;
      this.onloadend?.();
    });
  }
};
const raw = await new GLTFExporter().parseAsync(createProxyHead().scene, { binary: true });
await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready]);
const io = new NodeIO()
  .registerExtensions([EXTMeshoptCompression, KHRMeshQuantization])
  .registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const doc = await io.readBinary(new Uint8Array(raw));
await doc.transform(meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
const file = join(publicDir, 'models', 'twin.glb');
writeFileSync(join(work, 'raw.glb'), new Uint8Array(raw));
writeFileSync(file, await io.writeBinary(doc));
execFileSync(process.execPath, [join(root, 'scripts', 'check-twin.mjs'), file], { stdio: 'inherit' });

process.env.TWIN_PUBLIC_DIR = publicDir;
await build({ root, publicDir, outDir: join(work, 'dist'), logLevel: 'warn' });
console.log('testovací build dvojníka: .astro/twin-test/dist');
