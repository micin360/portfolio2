import type { UiKey } from '../i18n/ui';

/**
 * Sekce úvodní stránky v pořadí, v jakém jdou za sebou (id = kotva).
 * Pořadí hlídá test „sekce úvodní stránky ve správném pořadí“.
 */
export const SECTIONS = [
  { id: 'uvod', key: 'nav.home' },
  { id: 'profil', key: 'nav.profile' },
  { id: 'ukazka', key: 'reel.label' },
  { id: 'prace', key: 'nav.work' },
  { id: 'agenti', key: 'agents.title' },
  { id: 'dovednosti', key: 'nav.skills' },
  { id: 'kontakt', key: 'nav.contact' },
] as const satisfies readonly { id: string; key: UiKey }[];

/** Položky menu (bez ukázky – ta je hned pod profilem – a krátkého bloku o AI agentech). */
export const MENU = SECTIONS.filter((s) => s.id !== 'ukazka' && s.id !== 'agenti');
