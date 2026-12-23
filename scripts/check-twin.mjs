/**
 * check:twin – kontrola modelu dvojníka public/models/twin.glb. Návod: docs/dvojnik.md.
 *
 *   npm run check:twin                  soubor na webu (bez něj je kontrola v pořádku)
 *   node scripts/check-twin.mjs C:\cesta\twin.glb
 *
 * Hlídá rozpočet (velikost, trojúhelníky, textury), kompresi, klouby a tvary obličeje podle
 * smlouvy src/three/twin/contract.ts. Běží i v `npm run check`, tedy v CI u každého PR.
 * Nepotřebuje nainstalované balíčky, jen Node.js 24 nebo novější.
 */
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { BUDGET, JOINTS, LOOK_SHAPES, REQUIRED_JOINTS, SHAPES, shapeKey } from '../src/three/twin/contract.ts';

const LABEL = { head: 'hlava', neck: 'krk', eyeLeft: 'levé oko', eyeRight: 'pravé oko' };
const TEXTURES = { 'image/webp': 'EXT_texture_webp' };

/** Hlavička GLB + JSON + binární část. */
function parse(file) {
  if (file.length < 20 || file.toString('latin1', 0, 4) !== 'glTF') throw new Error('není to soubor GLB (binární glTF)');
  if (file.readUInt32LE(4) !== 2) throw new Error('jiná verze než glTF 2.0');
  let json;
  let bin = Buffer.alloc(0);
  for (let at = 12; at + 8 <= file.length; ) {
    const length = file.readUInt32LE(at);
    const type = file.readUInt32LE(at + 4);
    const chunk = file.subarray(at + 8, at + 8 + length);
    if (type === 0x4e4f534a) json = JSON.parse(chunk.toString('utf8'));
    else if (type === 0x004e4942) bin = chunk;
    at += 8 + length;
  }
  if (!json) throw new Error('chybí část s popisem scény');
  return { json, bin };
}

/** Rozměry WebP (VP8, VP8L, VP8X), PNG a JPEG z hlavičky; null = neznámý obrázek. */
export function imageSize(b) {
  if (b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') {
    const kind = b.toString('latin1', 12, 16);
    if (kind === 'VP8X') return { width: 1 + b.readUIntLE(24, 3), height: 1 + b.readUIntLE(27, 3) };
    if (kind === 'VP8 ') return { width: b.readUInt16LE(26) & 0x3fff, height: b.readUInt16LE(28) & 0x3fff };
    if (kind === 'VP8L') {
      const v = b.readUInt32LE(21);
      return { width: 1 + (v & 0x3fff), height: 1 + ((v >>> 14) & 0x3fff) };
    }
  }
  if (b.readUInt32BE(0) === 0x89504e47) return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) };
  if (b.readUInt16BE(0) === 0xffd8) {
    for (let i = 2; i + 9 < b.length; ) {
      const marker = b[i + 1];
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
        return { width: b.readUInt16BE(i + 7), height: b.readUInt16BE(i + 5) };
      }
      i += 2 + b.readUInt16BE(i + 2);
    }
  }
  return null;
}

/**
 * @param {Buffer} file
 * @returns {{ errors: string[], warnings: string[], info: string[] }}
 */
export function checkTwin(file) {
  const errors = [];
  const warnings = [];
  const info = [];
  let json;
  let bin;
  try {
    ({ json, bin } = parse(file));
  } catch (err) {
    return { errors: [`Soubor nejde přečíst: ${err.message}.`], warnings, info };
  }
  const mb = (n) => `${(n / 1024 / 1024).toFixed(2)} MB`;
  info.push(`velikost ${mb(file.length)}`);
  if (file.length > BUDGET.bytes) errors.push(`Soubor má ${mb(file.length)}, nejvýš smí mít ${mb(BUDGET.bytes)}.`);

  const nodes = json.nodes ?? [];
  const meshes = json.meshes ?? [];
  const parent = new Map();
  nodes.forEach((n, i) => (n.children ?? []).forEach((c) => parent.set(c, i)));

  /* ---------- trojúhelníky (každé použití meshe se kreslí znovu) ---------- */
  let triangles = 0;
  for (const node of nodes) {
    for (const p of meshes[node.mesh]?.primitives ?? []) {
      const count = json.accessors?.[p.indices ?? p.attributes?.POSITION]?.count ?? 0;
      const mode = p.mode ?? 4;
      triangles += mode === 4 ? count / 3 : mode === 5 || mode === 6 ? Math.max(0, count - 2) : 0;
    }
  }
  info.push(`trojúhelníků ${Math.round(triangles)}`);
  if (triangles === 0) errors.push('Model neobsahuje žádné trojúhelníky.');
  if (triangles > BUDGET.triangles) errors.push(`Model má ${Math.round(triangles)} trojúhelníků, nejvýš smí mít ${BUDGET.triangles}.`);

  /* ---------- komprese a vnější soubory ---------- */
  const used = new Set(json.extensionsUsed ?? []);
  if (used.has('KHR_draco_mesh_compression')) errors.push('Model je komprimovaný Dracem, web umí jen Meshopt. Exportujte znovu bez Draca.');
  else if (!used.has('EXT_meshopt_compression') && !used.has('KHR_meshopt_compression')) errors.push('Chybí komprese Meshopt (npx @gltf-transform/cli meshopt …).');
  if ([...(json.buffers ?? []), ...(json.images ?? [])].some((x) => x.uri && !x.uri.startsWith('data:'))) {
    errors.push('Model odkazuje na soubory vedle sebe. Exportujte jeden soubor GLB.');
  }

  /* ---------- textury ---------- */
  (json.images ?? []).forEach((image, i) => {
    const name = image.name || `č. ${i + 1}`;
    if (!TEXTURES[image.mimeType]) {
      const ktx = image.mimeType === 'image/ktx2' ? ' (KTX2 web neumí, dekodér není přibalený)' : '';
      errors.push(`Textura ${name} je ${image.mimeType ?? 'v neznámém formátu'}${ktx}, má být WebP.`);
    }
    const view = json.bufferViews?.[image.bufferView];
    if (!view) return;
    const size = imageSize(bin.subarray(view.byteOffset ?? 0, (view.byteOffset ?? 0) + view.byteLength));
    if (!size) return void (image.mimeType !== 'image/ktx2' && warnings.push(`Textura ${name}: rozměry se nepodařilo zjistit.`));
    info.push(`textura ${name} ${size.width} × ${size.height}`);
    if (Math.max(size.width, size.height) > BUDGET.texture) {
      errors.push(`Textura ${name} má ${size.width} × ${size.height} px, nejvýš smí mít ${BUDGET.texture} px.`);
    }
  });

  /* ---------- klouby ---------- */
  // stejné zjednodušení jmen jako při načtení ve three.js (mezery, tečky, závorky)
  const clean = (name) => name.replace(/\s/g, '_').replace(/[[\].:/]/g, '').toLowerCase();
  const find = (joint) => {
    for (const name of JOINTS[joint]) {
      const i = nodes.findIndex((n) => n.name && clean(n.name) === clean(name));
      if (i >= 0) return i;
    }
    return -1;
  };
  const found = Object.fromEntries(Object.keys(JOINTS).map((j) => [j, find(j)]));
  for (const joint of REQUIRED_JOINTS) {
    if (found[joint] < 0) errors.push(`Chybí ${LABEL[joint]}: uzel nebo kost ${JOINTS[joint].map((n) => `„${n}“`).join(' / ')}.`);
    else if (nodes[found[joint]].mesh !== undefined) {
      errors.push(`„${nodes[found[joint]].name}“ je přímo povrch. Má to být kost nebo prázdný uzel a povrch pod ním (komprese by posunula střed otáčení).`);
    }
  }
  const under = (child, ancestor) => {
    for (let i = parent.get(child); i !== undefined; i = parent.get(i)) if (i === ancestor) return true;
    return false;
  };
  if (found.head >= 0) {
    if (found.neck >= 0 && !under(found.head, found.neck)) errors.push('Hlava není pod krkem, otáčely by se každá zvlášť.');
    for (const eye of ['eyeLeft', 'eyeRight']) {
      if (found[eye] >= 0 && !under(found[eye], found.head)) errors.push(`${LABEL[eye][0].toUpperCase()}${LABEL[eye].slice(1)} není pod hlavou, zůstalo by při otočení na místě.`);
    }
  }

  /* ---------- tvary obličeje ---------- */
  const shapes = new Set();
  for (const mesh of meshes) {
    const targets = mesh.primitives?.[0]?.targets?.length ?? 0;
    if (!targets) continue;
    const names = mesh.extras?.targetNames;
    if (!Array.isArray(names) || names.length !== targets) {
      errors.push(`Tvary na „${mesh.name ?? '?'}“ nemají jména (chybí targetNames).`);
      continue;
    }
    names.forEach((n) => shapes.add(shapeKey(n)));
  }
  const missing = SHAPES.filter((n) => !shapes.has(n.toLowerCase()));
  if (missing.length) errors.push(`Chybí tvary obličeje: ${missing.join(', ')}.`);
  const allowed = new Set([...SHAPES, ...LOOK_SHAPES].map((n) => n.toLowerCase()));
  const extra = [...shapes].filter((n) => !allowed.has(n));
  if (extra.length) warnings.push(`Tvary, které web nepoužívá a jen zvětšují soubor: ${extra.join(', ')}.`);
  info.push(`tvary obličeje: ${shapes.size - extra.length} z ${allowed.size}`);
  if (json.animations?.length) warnings.push('Soubor obsahuje animace, web je nepoužije. Vypněte je při exportu.');
  if ((json.skins ?? []).some((s) => s.joints.length > 64)) warnings.push('Kostra má přes 64 kostí. Stačí krk, hlava a oči.');
  return { errors, warnings, info };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const given = process.argv[2];
  const path = given ?? fileURLToPath(new URL('../public/models/twin.glb', import.meta.url));
  if (!existsSync(path)) {
    if (given) {
      console.error(`✗ soubor ${path} neexistuje`);
      process.exit(1);
    }
    console.log('check:twin: public/models/twin.glb zatím není, není co kontrolovat');
    process.exit(0);
  }
  const { errors, warnings, info } = checkTwin(readFileSync(path));
  info.forEach((t) => console.log(`  ${t}`));
  warnings.forEach((t) => console.warn(`! ${t}`));
  errors.forEach((t) => console.error(`✗ ${t}`));
  if (errors.length) {
    console.error(`\ncheck:twin: ${errors.length} problémů, model na web nepatří. Návod: docs/dvojnik.md`);
    process.exit(1);
  }
  console.log('check:twin: OK');
}
