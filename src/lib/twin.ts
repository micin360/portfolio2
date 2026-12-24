/**
 * Digitální dvojník v úvodu: statický render a kde na něm hlava je, aby na něj 3D verze
 * navázala bez skoku v poloze a velikosti (src/three/twin/stage.ts). Návod: docs/dvojnik.md.
 */

/** Poloha hlavy v obrázku (podíly strany čtverce) a její natočení (radiány). */
export interface TwinFrame {
  /** střed mezi očima, zleva a shora */
  eyeX: number;
  eyeY: number;
  /** svisle od očí po temeno */
  eyeToTop: number;
  /** doprava / dolů / po směru hodin z pohledu návštěvníka */
  yaw: number;
  pitch: number;
  roll: number;
}

/** Záběr živé 3D verze v klidu: hlava, krk a ramena, pohled na návštěvníka. */
export const TWIN_LIVE: TwinFrame = { eyeX: 0.5, eyeY: 0.36, eyeToTop: 0.24, yaw: 0, pitch: 0, roll: 0 };

/** Hlava v obrázku (zleva, shora, zprava, zdola; podíly čtverce): tudy křivka na úvodní stránce nevede. */
export const TWIN_HEAD: Record<'render' | 'live', [number, number, number, number]> = {
  render: [0.17, 0.08, 0.82, 0.95],
  live: [0.29, 0.1, 0.71, 0.66],
};

/**
 * Statický render. Rozměry jsou skutečné rozlišení souboru – na stránce se nad ně nezvětšuje.
 * Poloha očí a temene je změřená z obrázku, natočení je odhad; dolaďuje se na zkušební stránce
 * /lab/twin/. Po výměně za snímek z ní stačí `frame: TWIN_LIVE`.
 */
export const TWIN_RENDER = {
  src: '/images/twin-render.webp',
  width: 768,
  height: 768,
  frame: { eyeX: 0.664, eyeY: 0.514, eyeToTop: 0.417, yaw: 0.73, pitch: 0, roll: 0.05 } as TwinFrame,
};
