/**
 * Barva každé práce: `bg` plocha, `ink` písmo (na ploše), tlačítko má barvy prohozené.
 * Obě jsou odvozené z renderu. Platí na úvodní stránce, ve výpisech i na detailu. Kontrast aspoň 4,5 : 1 hlídá `npm run check:contrast`.
 */
export interface WorkColor {
  bg: string;
  ink: string;
}

export const WORK_COLORS: Record<string, WorkColor> = {
  'cosmetic-bottles': { bg: '#004a76', ink: '#ffffff' },
  'metahuman-marvelous-substance': { bg: '#0d0b0a', ink: '#ff8a5c' },
  'button-device': { bg: '#161616', ink: '#ffffff' },
  'car-body-detail': { bg: '#b32a05', ink: '#ffffff' },
  cat: { bg: '#060b2e', ink: '#8fc8f0' },
  'metahuman-niagara-set-dressing': { bg: '#2a0d08', ink: '#ffb457' },
  'metahuman-likeness': { bg: '#0f0f16', ink: '#f0b088' },
  cloth: { bg: '#c4c4c4', ink: '#5d0420' },
  'pcg-foliage': { bg: '#20301a', ink: '#eef3c4' },
  'custom-cloth-solver': { bg: '#a9c9be', ink: '#3a1050' },
  'geo-nodes-booleans': { bg: '#000000', ink: '#ffffff' },
  'uv-manipulation': { bg: '#e4e4e4', ink: '#0a0a0a' },
  // Lab
  'anim-retargeting-rigging-skinning': { bg: '#15161c', ink: '#ff9a4d' },
  anorganic: { bg: '#0b1318', ink: '#a99bff' },
  'boiling-water': { bg: '#33363a', ink: '#f0d9c4' },
  'cards-tuck-out': { bg: '#b5b5b5', ink: '#141414' },
  cartoony: { bg: '#26104f', ink: '#f7b8dd' },
  'geometry-nodes-stairs': { bg: '#3d3d3d', ink: '#d3e0e6' },
  'lilith-sculpting': { bg: '#141414', ink: '#cfcfcf' },
  pyrofx: { bg: '#ebebeb', ink: '#a80f76' },
  'shader-editor-ngon': { bg: '#0a0a0a', ink: '#c8c8c8' },
  'snow-master-material': { bg: '#1d2a3d', ink: '#cfe2f5' },
  // projekty bez obrázku (nástroje)
  plain: { bg: '#212837', ink: '#ffffff' },
};

/** Barvy práce jako proměnné pro třídu .work-color (global.css). */
export function workStyle(slug: string): string {
  const c = WORK_COLORS[slug] ?? WORK_COLORS.plain;
  return `--bg:${c.bg};--ink:${c.ink}`;
}
