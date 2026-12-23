// @ts-check
import eslint from '@eslint/js';
import angular from 'angular-eslint';
import tseslint from 'typescript-eslint';

const nodeGlobals = {
  process: 'readonly',
  console: 'readonly',
  URL: 'readonly',
  Buffer: 'readonly',
  AbortSignal: 'readonly',
  Response: 'readonly',
  TextDecoder: 'readonly',
  fetch: 'readonly',
};

export default tseslint.config(
  {
    ignores: [
      // Agents work in checkouts under .claude/worktrees/.
      '.claude/',
      'dist/',
      'coverage/',
      'out-tsc/',
      '.angular/',
      'node_modules/',
      'playwright-report/',
      'test-results/',
    ],
  },
  {
    files: ['**/*.ts'],
    extends: [
      eslint.configs.recommended,
      ...tseslint.configs.strictTypeChecked,
      ...tseslint.configs.stylisticTypeChecked,
      ...angular.configs.tsRecommended,
    ],
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    processor: angular.processInlineTemplates,
    rules: {
      '@angular-eslint/component-selector': [
        'error',
        { type: 'element', prefix: 'wom', style: 'kebab-case' },
      ],
      '@angular-eslint/directive-selector': [
        'error',
        { type: 'attribute', prefix: 'wom', style: 'camelCase' },
      ],
      // Security: no ways around Angular's sanitiser (ASVS 5.3.3).
      'no-restricted-syntax': [
        'error',
        {
          selector: 'MemberExpression[property.name=/^bypassSecurityTrust/]',
          message: 'Do not bypass Angular sanitisation.',
        },
        {
          selector: "MemberExpression[property.name='innerHTML']",
          message: 'Do not write innerHTML; bind text instead.',
        },
        {
          selector: "ImportExpression:not([source.type='Literal'])",
          message:
            'Import a fixed address only: Trusted Types does not cover import() (docs/security/csp.md).',
        },
      ],
      'no-eval': 'error',
      'no-implied-eval': 'off',
      '@typescript-eslint/no-implied-eval': 'error',
    },
  },
  {
    // Browser globals are read in one place, so the rest runs under a fake platform (CLAUDE.md, ADR 0008).
    files: ['src/**/*.ts'],
    ignores: ['src/**/*.spec.ts', 'src/app/testing/**', 'src/app/platform/platform.ts'],
    rules: {
      'no-restricted-globals': [
        'error',
        ...[
          'window',
          'document',
          'navigator',
          'location',
          'history',
          'localStorage',
          'sessionStorage',
          'globalThis',
          'self',
          'top',
          'parent',
          'crypto',
          'fetch',
          'matchMedia',
        ].map((name) => ({ name, message: 'Reach the browser through PLATFORM (platform.ts).' })),
      ],
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              // Anchored, so that our own domain/qr is allowed.
              regex: '^qr(/|$)|/node_modules/',
              message: 'The qr package is for specs and e2e only (ADR 0010).',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['src/app/**/*.html'],
    extends: [...angular.configs.templateRecommended, ...angular.configs.templateAccessibility],
    rules: {
      // Style bindings write to the CSSOM, which the CSP allows (ADR 0002); static style attributes stay banned.
      '@angular-eslint/template/no-inline-styles': ['error', { allowBindToStyle: true }],
      '@angular-eslint/template/prefer-control-flow': 'error',
      '@angular-eslint/template/button-has-type': 'error',
    },
  },
  {
    files: ['**/*.mjs'],
    extends: [eslint.configs.recommended],
    languageOptions: {
      sourceType: 'module',
      globals: nodeGlobals,
    },
  },
);
