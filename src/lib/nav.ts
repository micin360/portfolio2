import type { UiKey } from '../i18n/ui';

/**
 * Sekce úvodní stránky v pořadí, v jakém jdou za sebou (id = kotva, `spoluprace` je navíc
 * v kontaktu). Pořadí hlídá test „sekce úvodní stránky ve správném pořadí“.
 */
export const SECTIONS = [
  { id: 'uvod', key: 'nav.home' },
  { id: 'ukazka', key: 'reel.label' },
  { id: 'prace', key: 'nav.work' },
  { id: 'agenti', key: 'agents.title' },
  { id: 'dovednosti', key: 'nav.skills' },
  { id: 'profil', key: 'nav.story' },
  { id: 'kontakt', key: 'nav.contact' },
] as const satisfies readonly { id: string; key: UiKey }[];

const IN_MENU: string[] = ['prace', 'dovednosti', 'profil', 'kontakt'];

/** Odkazy v horní liště. */
export const MENU = SECTIONS.filter((s) => IN_MENU.includes(s.id));
