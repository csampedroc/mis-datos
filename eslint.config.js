import { defineConfig } from 'eslint/config';
import tseslint from 'typescript-eslint';
import astro from 'eslint-plugin-astro';

export default defineConfig(
  {
    ignores: ['dist/', '.astro/', 'coverage/', 'playwright-report/', 'test-results/', 'dev-dist/'],
  },
  tseslint.configs.recommended,
  astro.configs.recommended,
);
