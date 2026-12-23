/** Vnitřní rozhraní mezi enginem a jednotlivými scénami (mimo veřejné API modulu). */
import type { AnimationClip, Object3D, PerspectiveCamera, Texture } from 'three';
import type { Quality } from './kit';

export interface PointerFrame {
  /** Poloha v souřadnicích kontejneru: -1…1 (mimo kontejner až ±2), y nahoru. */
  x: number;
  y: number;
  /** Rychlost v těchže jednotkách za sekundu. */
  vx: number;
  vy: number;
  /** Plynulá váha 0–1: kurzor nad kontejnerem / prst na něm. */
  weight: number;
  /** Je k dispozici reálný kurzor (myš) kdekoli na stránce. */
  hasMouse: boolean;
}

export interface FrameState {
  /** Sekundy od spuštění. */
  time: number;
  /** Délka snímku v sekundách (0 při statickém snímku). */
  dt: number;
  pointer: PointerFrame;
  /** Průchod sekce viewportem 0 (pod ním) → 0,5 (uprostřed) → 1 (nad ním). */
  progress: number;
  /** Rychlost posunu stránky ve výškách kontejneru za sekundu (kladně = posun dolů). */
  scrollVelocity: number;
  /** Statický snímek: všechno rovnou do klidové polohy, žádný čas. */
  settle: boolean;
}

export interface SlotScene {
  readonly root: Object3D;
  readonly camera: PerspectiveCamera;
  resize(width: number, height: number): void;
  update(frame: FrameState): void;
  dispose(): void;
}

export interface SlotKit {
  readonly quality: Quality;
  /** Sdílená radiální textura (stín, záře). Uvolní ji engine. */
  readonly radial: Texture;
}

export interface LoadedModel {
  readonly scene: Object3D;
  readonly animations: AnimationClip[];
}
