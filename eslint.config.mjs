import nextVitals from 'eslint-config-next/core-web-vitals';
import { defineConfig, globalIgnores } from 'eslint/config';
import tseslint from 'typescript-eslint';

export default defineConfig([
  globalIgnores([
    '**/.next/',
    '**/next-env.d.ts',
    'apps/api/drizzle/',
    'apps/ai/', // Python, checked by npm run check:ai
    '.lighthouseci/',
    'playwright-report/',
    'test-results/',
  ]),
  {
    files: ['apps/web/**/*.{ts,tsx}'],
    extends: [nextVitals],
    settings: { next: { rootDir: 'apps/web' } },
  },
  {
    files: ['apps/*/{src,test,evals}/**/*.{ts,tsx}'],
    extends: [tseslint.configs.recommendedTypeChecked],
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
  },
  {
    // Tests read untyped JSON answers and use async stand-ins that have nothing to wait for.
    files: ['apps/*/test/**/*.ts'],
    rules: {
      '@typescript-eslint/no-unsafe-assignment': 'off',
      '@typescript-eslint/no-unsafe-member-access': 'off',
      '@typescript-eslint/no-unsafe-return': 'off',
      '@typescript-eslint/require-await': 'off',
    },
  },
  {
    // These files are outside the apps' TypeScript projects, so they get the rules without types.
    files: ['*.ts', 'apps/*/*.ts', 'e2e/**/*.ts'],
    extends: [tseslint.configs.recommended],
  },
]);
