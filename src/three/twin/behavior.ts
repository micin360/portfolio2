/**
 * Chování dvojníka bez three.js: kam se dívá, jak se dotáčí hlava, mrkání a výraz.
 * Čisté počty nad časem a cílem pohledu (testuje se samostatně v tests/twin-model.spec.ts).
 *
 * Úhly v radiánech ve světě: yaw kladně = doprava na obrazovce, pitch kladně = dolů.
 * Oči míří na cíl hned, hlava se dotáčí pomaleji a jen v omezeném rozsahu; jak dojíždí,
 * oči se vracejí ke středu, takže součet pořád míří na cíl.
 */

/** Rozsahy. Kurzor na kraji okna = plný úhel pohledu. */
export const LIMITS = {
  gazeYaw: 0.66,
  gazePitch: 0.36,
  headYaw: 0.42,
  headPitch: 0.2,
  eyeYaw: 0.5,
  eyePitch: 0.32,
} as const;
/** Podíl pohledu, který převezme hlava; zbytek zůstane na očích. */
const HEAD_SHARE = 0.62;
/** Síla výrazu – jen náznak. */
const SMILE = 0.4;
const BROW = 0.45;
/** Nepravidelný odstup mrknutí a podíl dvojitých mrknutí. */
export const BLINK_GAP_MS = [1600, 4800] as const;
const DOUBLE_BLINK = 0.18;
const DOUBLE_GAP_MS = 120;

export interface Times {
  /** ms: oči, hlava, výraz (doba, za kterou je pohyb prakticky hotový) a celé mrknutí */
  eye: number;
  head: number;
  face: number;
  blink: number;
}
export interface Aim {
  /** −1…1: vlevo/vpravo, nahoru/dolů z pohledu návštěvníka; 0, 0 = přímo na něj */
  x: number;
  y: number;
}
export interface Mood {
  /** 0–1 */
  smile: number;
  brow: number;
}
export interface Pose {
  headYaw: number;
  headPitch: number;
  headRoll: number;
  /** vůči hlavě */
  eyeYaw: number;
  eyePitch: number;
  /** 0–1 */
  blink: number;
  smile: number;
  brow: number;
}

const clamp = (v: number, m: number) => Math.min(m, Math.max(-m, v));
/** Část zbývající dráhy za dt, když má být za `ms` hotovo z 95 % (3 časové konstanty). */
const ease = (dt: number, ms: number) => 1 - Math.exp((-3 * dt) / ms);

export class Mind {
  readonly pose: Pose = { headYaw: 0, headPitch: 0, headRoll: 0, eyeYaw: 0, eyePitch: 0, blink: 0, smile: 0, brow: 0 };
  blinks = 0;
  /** Nejbližší další mrknutí (ms, stejné hodiny jako `now`). */
  nextBlink = 0;
  private blinkStart = 0;
  private readonly times: Times;
  private readonly random: () => number;

  constructor(times: Times, random: () => number = Math.random) {
    this.times = times;
    this.random = random;
  }

  /** Jeden krok. Vrací true, dokud se něco hýbe. */
  step(now: number, dt: number, aim: Aim, mood: Mood, mayBlink: boolean): boolean {
    const p = this.pose;
    const yaw = clamp(aim.x, 1) * LIMITS.gazeYaw;
    const pitch = clamp(aim.y, 1) * LIMITS.gazePitch;
    const head = ease(dt, this.times.head);
    const eye = ease(dt, this.times.eye);
    const face = ease(dt, this.times.face);
    let left = 0;
    const move = (key: keyof Pose, to: number, k: number) => {
      const d = to - p[key];
      if (Math.abs(d) < 0.0015) p[key] = to;
      else {
        p[key] += d * k;
        left++;
      }
    };
    move('headYaw', clamp(yaw * HEAD_SHARE, LIMITS.headYaw), head);
    move('headPitch', clamp(pitch * HEAD_SHARE, LIMITS.headPitch), head);
    move('headRoll', 0, head);
    // oči doplňují to, co hlava ještě (nebo už) nestihla
    move('eyeYaw', clamp(yaw - p.headYaw, LIMITS.eyeYaw), eye);
    move('eyePitch', clamp(pitch - p.headPitch, LIMITS.eyePitch), eye);
    move('smile', mood.smile * SMILE, face);
    move('brow', mood.brow * BROW, face);
    this.stepBlink(now, mayBlink);
    return left > 0 || this.blinkStart > 0;
  }

  private stepBlink(now: number, mayBlink: boolean) {
    if (!this.blinkStart && mayBlink && now >= this.nextBlink) {
      this.blinkStart = now;
      this.blinks++;
    }
    if (!this.blinkStart) return;
    const t = (now - this.blinkStart) / this.times.blink;
    if (t >= 1) {
      this.blinkStart = 0;
      this.pose.blink = 0;
      const [min, max] = BLINK_GAP_MS;
      this.nextBlink = now + (this.random() < DOUBLE_BLINK ? DOUBLE_GAP_MS : min + this.random() * (max - min));
      return;
    }
    // zavřít rychle (třetina doby), otevřít pomaleji, oboje měkce
    const v = t < 0.35 ? t / 0.35 : 1 - (t - 0.35) / 0.65;
    this.pose.blink = v * v * (3 - 2 * v);
  }
}
