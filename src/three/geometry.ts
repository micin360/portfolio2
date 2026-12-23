/**
 * Procedurální geometrie psaná od nuly:
 *  - uzavřená trubice s proměnlivým eliptickým průřezem a zkrutem podél libovolné uzavřené křivky
 *    (rámce paralelním transportem s rozpočítanou chybou uzavření → žádný šev ani skok),
 *  - superelipsoid („měkký oblázek“) s analytickými normálami → dokonale hladký odlesk.
 */
import { BufferAttribute, BufferGeometry, Color, Quaternion, SphereGeometry, Vector3 } from 'three';

export type CurveFn = (t: number, out: Vector3) => Vector3;

export interface TubeOptions {
  tubularSegments: number;
  radialSegments: number;
  /** Poloosy průřezu v daném místě t ∈ [0, 1). */
  section: (t: number) => { a: number; b: number };
  /** Natočení průřezu (rad); kvůli souměrnosti elipsy musí na konci dát násobek π. */
  twist?: (t: number) => number;
  /** Barva vrcholů podél křivky (volitelné). */
  color?: (t: number, out: Color) => Color;
}

/** Torus knot (p, q) ve tvaru, kde uzel leží čelem ke kameře (rovina xy). */
export function torusKnotCurve(p: number, q: number, radius: number): CurveFn {
  return (t, out) => {
    const u = t * Math.PI * 2 * p;
    const qu = (q / p) * u;
    const r = (2 + Math.cos(qu)) * 0.5 * radius;
    return out.set(r * Math.cos(u), r * Math.sin(u), Math.sin(qu) * 0.5 * radius);
  };
}

export function createClosedTube(curve: CurveFn, o: TubeOptions): BufferGeometry {
  const n = o.tubularSegments;
  const m = o.radialSegments;
  const points: Vector3[] = [];
  const tangents: Vector3[] = [];
  for (let i = 0; i < n; i++) points.push(curve(i / n, new Vector3()));
  for (let i = 0; i < n; i++) {
    const prev = points[(i - 1 + n) % n];
    const next = points[(i + 1) % n];
    tangents.push(new Vector3().subVectors(next, prev).normalize());
  }

  // paralelní transport normály
  const normals: Vector3[] = [];
  const t0 = tangents[0];
  const seed = Math.abs(t0.x) < 0.9 ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0);
  normals.push(new Vector3().crossVectors(t0, seed).cross(t0).normalize());
  const q = new Quaternion();
  for (let i = 1; i <= n; i++) {
    q.setFromUnitVectors(tangents[i - 1], tangents[i % n]);
    const nn = normals[i - 1].clone().applyQuaternion(q);
    if (i < n) normals.push(nn.normalize());
    else {
      // chyba uzavření: o kolik se normála po oběhu pootočila kolem tečny
      const cross = new Vector3().crossVectors(nn, normals[0]);
      const closure = Math.atan2(cross.dot(tangents[0]), nn.dot(normals[0]));
      for (let k = 1; k < n; k++) {
        normals[k].applyAxisAngle(tangents[k], (closure * k) / n);
      }
    }
  }

  const positions = new Float32Array(n * m * 3);
  const colors = o.color ? new Float32Array(n * m * 3) : null;
  const binormal = new Vector3();
  const v = new Vector3();
  const col = new Color();
  for (let i = 0; i < n; i++) {
    const t = i / n;
    const { a, b } = o.section(t);
    const phi = o.twist ? o.twist(t) : 0;
    const cp = Math.cos(phi);
    const sp = Math.sin(phi);
    const N = normals[i];
    binormal.crossVectors(tangents[i], N);
    if (colors && o.color) o.color(t, col);
    for (let j = 0; j < m; j++) {
      const ang = (j / m) * Math.PI * 2;
      const x = Math.cos(ang) * a;
      const y = Math.sin(ang) * b;
      const xr = x * cp - y * sp;
      const yr = x * sp + y * cp;
      v.copy(points[i]).addScaledVector(N, xr).addScaledVector(binormal, yr);
      const k = (i * m + j) * 3;
      positions[k] = v.x;
      positions[k + 1] = v.y;
      positions[k + 2] = v.z;
      if (colors) {
        colors[k] = col.r;
        colors[k + 1] = col.g;
        colors[k + 2] = col.b;
      }
    }
  }

  // sdílené vrcholy v obou směrech → computeVertexNormals dá hladké normály bez švu
  const indices = new Uint32Array(n * m * 6);
  let w = 0;
  for (let i = 0; i < n; i++) {
    const i1 = (i + 1) % n;
    for (let j = 0; j < m; j++) {
      const j1 = (j + 1) % m;
      const a = i * m + j;
      const b = i1 * m + j;
      const c = i1 * m + j1;
      const d = i * m + j1;
      // pořadí volené tak, aby normály trojúhelníků mířily ven (T × tečna průřezu míří dovnitř)
      indices[w++] = a;
      indices[w++] = d;
      indices[w++] = b;
      indices[w++] = b;
      indices[w++] = d;
      indices[w++] = c;
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  if (colors) geometry.setAttribute('color', new BufferAttribute(colors, 3));
  geometry.setIndex(new BufferAttribute(indices, 1));
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

/**
 * Superelipsoid |x/a|^e + |y/b|^e + |z/c|^e = 1. Pro e ≈ 2,5–3,5 je to „měkký kvádr“,
 * oblázek s plochými boky a zaoblenými hranami. Normály počítáme z gradientu, ne z trojúhelníků.
 */
export function createSuperellipsoid(
  a: number,
  b: number,
  c: number,
  exponent: number,
  widthSegments: number,
  heightSegments: number,
): BufferGeometry {
  const geometry = new SphereGeometry(1, widthSegments, heightSegments);
  const pos = geometry.getAttribute('position');
  const nor = geometry.getAttribute('normal');
  const d = new Vector3();
  const n = new Vector3();
  const e = exponent;
  for (let i = 0; i < pos.count; i++) {
    d.set(pos.getX(i), pos.getY(i), pos.getZ(i)).normalize();
    const f =
      Math.pow(Math.abs(d.x / a), e) + Math.pow(Math.abs(d.y / b), e) + Math.pow(Math.abs(d.z / c), e);
    const s = Math.pow(f, -1 / e);
    const x = d.x * s;
    const y = d.y * s;
    const z = d.z * s;
    pos.setXYZ(i, x, y, z);
    n.set(
      (Math.sign(x) * Math.pow(Math.abs(x / a), e - 1)) / a,
      (Math.sign(y) * Math.pow(Math.abs(y / b), e - 1)) / b,
      (Math.sign(z) * Math.pow(Math.abs(z / c), e - 1)) / c,
    );
    if (n.lengthSq() < 1e-12) n.copy(d);
    n.normalize();
    nor.setXYZ(i, n.x, n.y, n.z);
  }
  pos.needsUpdate = true;
  nor.needsUpdate = true;
  geometry.computeBoundingSphere();
  return geometry;
}
