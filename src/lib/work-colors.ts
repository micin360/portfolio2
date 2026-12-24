/**
 * Barva každé práce: `bg` plocha, `ink` písmo (na ploše), tlačítko má barvy prohozené.
 * Obě jsou odvozené z renderu. Kontrast aspoň 4,5 : 1 hlídá `npm run check:contrast`.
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
  cat: { bg: '#6195ce', ink: '#0c1d4d' },
  'metahuman-niagara-set-dressing': { bg: '#2a0d08', ink: '#ffb457' },
  'metahuman-likeness': { bg: '#0f0f16', ink: '#f0b088' },
  cloth: { bg: '#c4c4c4', ink: '#5d0420' },
  'pcg-foliage': { bg: '#20301a', ink: '#eef3c4' },
};
