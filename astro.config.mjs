// @ts-check
import { defineConfig } from 'astro/config';

// https://docs.astro.build/en/reference/configuration-reference/
export default defineConfig({
  site: 'https://micin360.github.io',
  base: '/portfolio2',
  trailingSlash: 'always',
  output: 'static',
  i18n: {
    defaultLocale: 'cs',
    locales: ['cs', 'en'],
    routing: {
      // čeština bez prefixu (/portfolio2/), angličtina pod /portfolio2/en/
      prefixDefaultLocale: false,
    },
  },
  vite: {
    build: {
      // three.js se načítá líně jen pro 3D místa – výchozí varování na 500 kB je tu zbytečné.
      chunkSizeWarningLimit: 800,
    },
  },
});
