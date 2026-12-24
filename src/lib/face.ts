/**
 * Kde je v obrázku dvojníka (twin.ts) hlava: zleva, shora, zprava, zdola, podíly strany čtverce. Křivka na
 * úvodní stránce tudy nevede. Samostatně, aby si ji křivka nestahovala spolu s dvojníkem.
 */
export const TWIN_HEAD: Record<'render' | 'live', [number, number, number, number]> = {
  render: [0.17, 0.08, 0.82, 0.95],
  live: [0.29, 0.1, 0.71, 0.66],
};
