/**
 * Procedurální geometrie psaná od nuly: superelipsoid („měkký oblázek“) s analytickými
 * normálami → dokonale hladký odlesk.
 */
import { SphereGeometry, Vector3, type BufferGeometry } from 'three';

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
