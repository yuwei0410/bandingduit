import nextVitals from 'eslint-config-next/core-web-vitals';
import { defineConfig, globalIgnores } from 'eslint/config';
import tseslint from 'typescript-eslint';

// The architecture rules of CLAUDE.md. A later block replaces a rule's settings instead of adding
// to them, so each block below lists everything that applies to its files.
const ONLY_API = 'Only apps/api touches the database. Ask the API instead.';
const DATABASE_LIBRARY = { group: ['pg', 'drizzle-orm', 'drizzle-orm/**', 'drizzle-kit'], message: ONLY_API };
const API_CODE = { group: ['**/api/src/**', '@bandingduit/api*'], message: ONLY_API };
const GEMINI_LIBRARY = {
  group: ['@google/genai', '@google/generative-ai'],
  message: 'Only apps/ai calls Gemini, so that questions are redacted first.',
};
const GEMINI_ADDRESS = ['Literal[value=/generativelanguage/]', 'TemplateElement[value.raw=/generativelanguage/]']
  .map((selector) => ({ selector, message: GEMINI_LIBRARY.message }));
const NO_COOKIES = 'Only /admin and /api/auth may read cookies: a public page that does is no longer prebuilt.';
const MAY_READ_COOKIES = [
  'apps/web/src/app/admin/**', 'apps/web/src/app/api/auth/**', 'apps/web/src/lib/admin-api.ts',
];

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
    files: ['apps/*/{src,test,evals}/**/*.{ts,tsx}', 'packages/*/{src,test}/**/*.ts'],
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
    files: ['apps/web/**/*.{ts,tsx}', 'e2e/**/*.ts'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [DATABASE_LIBRARY, API_CODE, GEMINI_LIBRARY] }],
    },
  },
  {
    // Website tests may borrow the API's sample data, which needs no database.
    files: ['apps/web/test/**/*.ts'],
    rules: { 'no-restricted-imports': ['error', { patterns: [DATABASE_LIBRARY, GEMINI_LIBRARY] }] },
  },
  {
    // Both the website and the API use the catalogue, so it may depend on neither.
    files: ['packages/**/*.ts'],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [DATABASE_LIBRARY, GEMINI_LIBRARY, {
          group: ['**/apps/**', '@bandingduit/*', 'next', 'next/**', 'react', 'react-dom', 'react/**'],
          message: 'The catalogue is plain code that the website and the API share.',
        }],
      }],
    },
  },
  {
    files: ['apps/api/**/*.ts'],
    rules: { 'no-restricted-imports': ['error', { patterns: [GEMINI_LIBRARY] }] },
  },
  {
    files: ['{apps,packages}/*/**/*.{ts,tsx}', 'e2e/**/*.ts'],
    rules: { 'no-restricted-syntax': ['error', ...GEMINI_ADDRESS] },
  },
  {
    // The public part of the website.
    files: ['apps/web/src/**/*.{ts,tsx}'],
    ignores: MAY_READ_COOKIES,
    rules: {
      'no-restricted-imports': ['error', {
        paths: [{ name: 'next/headers', importNames: ['cookies'], message: NO_COOKIES }],
        patterns: [DATABASE_LIBRARY, API_CODE, GEMINI_LIBRARY, { group: ['**/admin-api'], message: NO_COOKIES }],
      }],
      'no-restricted-syntax': [
        'error', ...GEMINI_ADDRESS,
        { selector: "MemberExpression[property.name='cookies']", message: NO_COOKIES },
      ],
    },
  },
  {
    // These files are outside the apps' TypeScript projects, so they get the rules without types.
    files: ['*.ts', 'apps/*/*.ts', 'e2e/**/*.ts'],
    extends: [tseslint.configs.recommended],
  },
]);
