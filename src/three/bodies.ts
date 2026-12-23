/**
 * Vlastní jednoduchá fyzika vznášejících se těles (bez knihovny):
 *  - pružina k domovské poloze + tlumení,
 *  - odpuzování od kurzoru/prstu (válec kolem paprsku z kamery) a „strhnutí“ jeho pohybem,
 *  - vzájemné odpuzování koulí, aby se tělesa neprolínala,
 *  - setrvačnost při posunu stránky,
 *  - rotace z úhlové rychlosti, která se po šťouchnutí vrací ke klidnému otáčení.
 * Integrace je semi-implicitní Euler s pevným krokem, takže chování nezávisí na snímkové frekvenci.
 */
import { Quaternion, Vector3 } from 'three';

export interface Body {
  readonly home: Vector3;
  readonly position: Vector3;
  readonly velocity: Vector3;
  readonly quaternion: Quaternion;
  readonly angularVelocity: Vector3;
  /** Klidové otáčení, ke kterému se úhlová rychlost vrací (rad/s). */
  readonly baseSpin: Vector3;
  /** Poloměr pro srážky a dosah kurzoru (světové jednotky). */
  radius: number;
  /** 0 = vpředu, 1 = vzadu; vzdálenější tělesa reagují měkčeji. */
  depth: number;
  /** Když je nastaveno, natočení se pružinou vrací k této orientaci (díly modelu). */
  readonly restQuaternion?: Quaternion;
}

export interface Pusher {
  /** Počátek a směr paprsku (kamera → kurzor) ve světových souřadnicích. */
  readonly origin: Vector3;
  readonly direction: Vector3;
  /** Rychlost kurzoru ve světových jednotkách/s (v rovině z = 0). */
  readonly velocity: Vector3;
  /** 0–1, plynule náběh/doběh. */
  weight: number;
  /** Dosah ve světových jednotkách. */
  radius: number;
}

export interface BodyParams {
  stiffness: number;
  damping: number;
  pushStrength: number;
  dragStrength: number;
  collisionStiffness: number;
  maxSpeed: number;
  /** Síla působící svisle (setrvačnost při posunu stránky), světové jednotky/s². */
  scrollForce: number;
  orientStiffness: number;
}

export const DEFAULT_BODY_PARAMS: BodyParams = {
  stiffness: 7,
  damping: 3.4,
  pushStrength: 46,
  dragStrength: 5,
  collisionStiffness: 55,
  maxSpeed: 9,
  scrollForce: 0,
  orientStiffness: 6,
};

const STEP = 1 / 120;
const MAX_STEPS = 10;

const tmpA = new Vector3();
const tmpB = new Vector3();
const tmpQ = new Quaternion();
const tmpQ2 = new Quaternion();
const Z = new Vector3(0, 0, 1);

export function createBody(home: Vector3, radius: number, depth: number, rest?: Quaternion): Body {
  return {
    home: home.clone(),
    position: home.clone(),
    velocity: new Vector3(),
    quaternion: rest ? rest.clone() : new Quaternion(),
    angularVelocity: new Vector3(),
    baseSpin: new Vector3(),
    radius,
    depth,
    restQuaternion: rest?.clone(),
  };
}

export class BodySystem {
  private accumulator = 0;
  readonly params: BodyParams;

  constructor(
    readonly bodies: Body[],
    params: Partial<BodyParams> = {},
  ) {
    this.params = { ...DEFAULT_BODY_PARAMS, ...params };
  }

  /** Okamžitě do klidu (statický snímek, první snímek). */
  settle(): void {
    for (const b of this.bodies) {
      b.position.copy(b.home);
      b.velocity.set(0, 0, 0);
      b.angularVelocity.copy(b.baseSpin);
      if (b.restQuaternion) b.quaternion.copy(b.restQuaternion);
    }
    this.accumulator = 0;
  }

  step(dt: number, pushers: readonly Pusher[]): void {
    this.accumulator = Math.min(this.accumulator + dt, STEP * MAX_STEPS);
    while (this.accumulator >= STEP) {
      this.substep(STEP, pushers);
      this.accumulator -= STEP;
    }
  }

  private substep(h: number, pushers: readonly Pusher[]): void {
    const p = this.params;
    const bodies = this.bodies;

    // vzájemné odpuzování (O(n²), při ~30 tělesech zanedbatelné)
    for (let i = 0; i < bodies.length; i++) {
      const a = bodies[i];
      for (let j = i + 1; j < bodies.length; j++) {
        const b = bodies[j];
        tmpA.subVectors(a.position, b.position);
        const min = (a.radius + b.radius) * 1.04;
        const d2 = tmpA.lengthSq();
        if (d2 >= min * min || d2 < 1e-8) continue;
        const d = Math.sqrt(d2);
        const push = ((min - d) / min) * p.collisionStiffness * h;
        tmpA.multiplyScalar(push / d);
        a.velocity.add(tmpA);
        b.velocity.sub(tmpA);
      }
    }

    for (const b of bodies) {
      const softness = 1 - b.depth * 0.45;

      // pružina + tlumení
      tmpA.subVectors(b.home, b.position).multiplyScalar(p.stiffness);
      tmpA.addScaledVector(b.velocity, -p.damping);
      tmpA.y += p.scrollForce * (0.55 + b.depth * 0.9);

      // kurzor / prst
      for (const pu of pushers) {
        if (pu.weight <= 0.001) continue;
        // bod na paprsku ve stejné hloubce jako těleso
        const t = (b.position.z - pu.origin.z) / pu.direction.z;
        tmpB.copy(pu.origin).addScaledVector(pu.direction, t);
        tmpB.subVectors(b.position, tmpB);
        tmpB.z = 0;
        const reach = pu.radius + b.radius;
        const d = tmpB.length();
        if (d >= reach) continue;
        const f = 1 - d / reach;
        const falloff = f * f * pu.weight * softness;
        if (d > 1e-4) tmpB.multiplyScalar(1 / d);
        else tmpB.set(1, 0, 0);
        tmpA.addScaledVector(tmpB, p.pushStrength * falloff);
        tmpA.z -= p.pushStrength * 0.25 * falloff; // lehce i do hloubky
        tmpA.addScaledVector(pu.velocity, p.dragStrength * falloff);
        // šťouchnutí roztočí těleso kolem osy kolmé na směr tlaku
        b.angularVelocity.addScaledVector(tmpB.cross(Z), -falloff * 18 * h);
      }

      b.velocity.addScaledVector(tmpA, h);
      const speed = b.velocity.length();
      if (speed > p.maxSpeed) b.velocity.multiplyScalar(p.maxSpeed / speed);
      b.position.addScaledVector(b.velocity, h);

      // rotace
      if (b.restQuaternion) {
        // pružina orientace zpět ke klidové
        tmpQ.copy(b.quaternion).invert().premultiply(b.restQuaternion); // rest * q^-1
        if (tmpQ.w < 0) tmpQ.set(-tmpQ.x, -tmpQ.y, -tmpQ.z, -tmpQ.w);
        tmpA.set(tmpQ.x, tmpQ.y, tmpQ.z).multiplyScalar(2 * p.orientStiffness);
        b.angularVelocity.addScaledVector(tmpA, h);
        b.angularVelocity.multiplyScalar(Math.exp(-3 * h));
      } else {
        // návrat ke klidovému otáčení
        b.angularVelocity.lerp(b.baseSpin, 1 - Math.exp(-1.2 * h));
      }
      const w = b.angularVelocity.length();
      if (w > 1e-6) {
        tmpQ2.setFromAxisAngle(tmpA.copy(b.angularVelocity).multiplyScalar(1 / w), w * h);
        b.quaternion.premultiply(tmpQ2).normalize();
      }
    }
  }
}
