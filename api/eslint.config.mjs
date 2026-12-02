// @ts-check
import eslint from '@eslint/js'
import prettier from 'eslint-config-prettier'
import { createTypeScriptImportResolver } from 'eslint-import-resolver-typescript'
import importPlugin from 'eslint-plugin-import-x'
import n from 'eslint-plugin-n'
import unusedImports from 'eslint-plugin-unused-imports'
import globals from 'globals'
import tseslint from 'typescript-eslint'
import { defineConfig } from 'eslint/config'

// ── Layer rules (AGENTS.md §2): what each layer may not import ─────────────────

const NO_EXPRESS = {
  name: 'express',
  message: 'Keep Express in *.controller.ts / *.routes.ts.',
}
const NO_HTTP_STATUS = {
  name: '@/shared/constants',
  importNames: ['HttpStatus'],
  message: 'Business logic must not pick HTTP status codes. Throw a domain error instead.',
}
const NO_HTTP = {
  group: ['@/core/middleware', '@/core/middleware/*', '@/shared/constants/http-status*'],
  message: 'HTTP plumbing belongs in *.routes.ts / *.controller.ts.',
}
const NO_DB = {
  group: ['@/core/database', '@/core/database/*', 'drizzle-orm', 'drizzle-orm/*', '@libsql/*'],
  allowTypeImports: true, // table and row types are shared by every layer
  message: 'Only *.repository.ts talks to the DB. Use `import type` for its types.',
}
const NO_FEATURE_INTERNALS = {
  group: ['@/features/*/*'],
  message: 'Import another feature via its public API (@/features/<name>).',
}
// Matches the written path, so `@/` aliases pass (import/no-relative-parent-imports
// judges the resolved path and flags them too)
const NO_PARENT_RELATIVE = {
  group: ['../*'],
  message: 'Use the `@/` alias instead of `../`.',
}
const ALWAYS_BANNED = [NO_FEATURE_INTERNALS, NO_PARENT_RELATIVE]

// typescript-eslint's version, because the core rule has no `allowTypeImports`
const RESTRICTED_IMPORTS = '@typescript-eslint/no-restricted-imports'

/**
 * (files, ...bans) → a config that bans those imports in those files.
 * ALWAYS_BANNED is always included: a later restricted-imports config replaces
 * the earlier one instead of merging, so every layer must repeat it.
 * @param {string[]} files
 * @param {...Record<string, unknown>} bans
 * @returns {import('eslint').Linter.Config}
 */
const restrictImports = (files, ...bans) => ({
  files,
  rules: {
    [RESTRICTED_IMPORTS]: [
      'error',
      {
        paths: bans.filter((ban) => 'name' in ban),
        patterns: [...ALWAYS_BANNED, ...bans.filter((ban) => 'group' in ban)],
      },
    ],
  },
})

/** Import rules shared by src/ and scripts/. */
const importRules = {
  '@typescript-eslint/consistent-type-imports': [
    'error',
    { prefer: 'type-imports', fixStyle: 'separate-type-imports' },
  ],
  'import/consistent-type-specifier-style': ['error', 'prefer-top-level'],
  'import/no-duplicates': 'error',
  'import/order': [
    'error',
    {
      groups: [['builtin', 'external'], 'internal', ['parent', 'sibling', 'index'], 'type'],
      pathGroups: [{ pattern: '@/**', group: 'internal', position: 'after' }],
      pathGroupsExcludedImportTypes: ['builtin'],
      alphabetize: { order: 'asc', caseInsensitive: true },
      'newlines-between': 'never',
    },
  ],
  '@typescript-eslint/no-unused-vars': 'off', // handled by unused-imports (auto-fixable)
  'unused-imports/no-unused-imports': 'error',
  'unused-imports/no-unused-vars': ['warn', { varsIgnorePattern: '^_', argsIgnorePattern: '^_' }],
}

const typeScript = [
  eslint.configs.recommended,
  tseslint.configs.recommendedTypeChecked,
  prettier, // last: turns off rules that fight Prettier
]
const plugins = { import: importPlugin, 'unused-imports': unusedImports, n }

export default defineConfig(
  { ignores: ['node_modules/**', 'dist/**', 'coverage/**', 'eslint.config.mjs'] },

  {
    files: ['src/**/*.ts'],
    extends: typeScript,
    languageOptions: {
      globals: globals.node,
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    plugins,
    // Without these, import/no-cycle can't resolve `@/` or extensionless imports and skips
    // `.ts` files (import-x reads only `.js` by default), so it silently does nothing
    settings: {
      ...importPlugin.flatConfigs.typescript.settings,
      'import-x/resolver-next': [createTypeScriptImportResolver()],
    },
    rules: {
      // Correctness
      eqeqeq: 'error',
      curly: ['error', 'all'],
      'no-eval': 'error',
      '@typescript-eslint/switch-exhaustiveness-check': [
        'error',
        { considerDefaultExhaustiveForUnions: true },
      ],
      '@typescript-eslint/no-non-null-assertion': 'warn',
      '@typescript-eslint/no-unnecessary-condition': 'warn',
      '@typescript-eslint/promise-function-async': 'warn',
      '@typescript-eslint/require-await': 'off',
      complexity: ['warn', { max: 15 }],

      // Node
      'n/no-deprecated-api': 'error',
      'n/no-extraneous-import': 'error',
      'n/no-unsupported-features/node-builtins': ['error', { version: '>=26' }],

      // Logging & env — use the winston logger and the validated `env` (core/config)
      'no-console': ['error', { allow: ['warn', 'error'] }],
      'no-process-env': 'warn',

      // Imports
      ...importRules,
      'import/no-cycle': 'error',
      'no-restricted-imports': 'off',
      [RESTRICTED_IMPORTS]: ['error', { patterns: ALWAYS_BANNED }],
    },
  },

  // Feature layers (AGENTS.md §2)
  restrictImports(
    ['src/features/**/*.{service,entity,type}.ts'],
    NO_EXPRESS,
    NO_HTTP_STATUS,
    NO_HTTP,
    NO_DB
  ),
  // *.repository.*.ts: the drizzle/memory files still being merged into *.repository.ts
  restrictImports(
    ['src/features/**/*.repository.ts', 'src/features/**/*.repository.*.ts'],
    NO_EXPRESS,
    NO_HTTP_STATUS,
    NO_HTTP
  ),
  restrictImports(['src/features/**/*.{controller,routes,schema}.ts'], NO_DB),

  // env.ts loads env and logs before the logger exists
  {
    files: ['src/core/config/env/env.ts'],
    rules: { 'no-console': 'off', 'no-process-env': 'off' },
  },

  {
    files: ['**/*.test.ts'],
    rules: {
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-non-null-assertion': 'off',
      'no-console': 'off',
    },
  },

  // CLI scripts (setup-env, dev-oidc): print with console and exit with a status code
  {
    files: ['scripts/**/*.ts'],
    extends: typeScript,
    languageOptions: {
      globals: globals.node,
      parserOptions: { project: './scripts/tsconfig.json', tsconfigRootDir: import.meta.dirname },
    },
    plugins,
    rules: importRules,
  }
)
