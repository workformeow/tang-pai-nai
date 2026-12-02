// @ts-check
import eslint from '@eslint/js'
import angular from 'angular-eslint'
import prettier from 'eslint-config-prettier'
import { createTypeScriptImportResolver } from 'eslint-import-resolver-typescript'
import importPlugin from 'eslint-plugin-import-x'
import unusedImports from 'eslint-plugin-unused-imports'
import tseslint from 'typescript-eslint'
import { defineConfig } from 'eslint/config'
import { readdirSync } from 'node:fs'

// Import order mirrors api/eslint.config.mjs (builtin+external → @/ internal →
// relative → type), with @angular/** and rxjs hoisted to the top of the external group.
/** @type {['error', Record<string, unknown>]} */
const importOrderRule = [
  'error',
  {
    groups: [['builtin', 'external'], 'internal', ['parent', 'sibling', 'index'], 'type'],
    pathGroups: [
      { pattern: '@angular/**', group: 'external', position: 'before' },
      { pattern: 'rxjs', group: 'external', position: 'before' },
      { pattern: 'rxjs/**', group: 'external', position: 'before' },
      // Match the @/* alias defined in tsconfig.json
      { pattern: '@/**', group: 'internal', position: 'after' },
    ],
    pathGroupsExcludedImportTypes: ['builtin'],
    alphabetize: { order: 'asc', caseInsensitive: true },
    'newlines-between': 'never',
  },
]

// ── Import bans (AGENTS.md §2) ─────────────────────────────────────────────────

const NO_FEATURE_INTERNALS = {
  group: ['@/features/*/*'],
  message: 'Import another feature via its public API (@/features/<name>).',
}
// Matches the written path, so `@/` aliases pass (import/no-relative-parent-imports
// judges the resolved path and flags them too)
const NO_PARENT_RELATIVE = {
  group: ['../*', '../**'],
  message: 'Use the `@/` alias instead of `../`.',
}
const ALWAYS_BANNED = [NO_FEATURE_INTERNALS, NO_PARENT_RELATIVE]

// typescript-eslint's version, as in the API (the core rule has no `allowTypeImports`)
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

// Layer direction: features → core → shared, layout → sheets → core → shared
/** @param {string} layer @param {string[]} banned */
const layerBan = (layer, banned) => ({
  group: banned.flatMap((name) => [`@/${name}`, `@/${name}/**`]),
  message: `${layer}/ must not import ${banned.map((name) => `${name}/`).join(', ')} (AGENTS.md §2, dependency direction).`,
})
const layerConfigs = [
  { layer: 'shared', banned: ['core', 'layout', 'sheets', 'features'] },
  { layer: 'core', banned: ['layout', 'sheets', 'features'] },
  { layer: 'sheets', banned: ['layout', 'features'] },
  { layer: 'layout', banned: ['features'] },
].map(({ layer, banned }) => ({
  ...restrictImports([`src/app/${layer}/**/*.ts`], layerBan(layer, banned)),
  // Specs may read app-wide fixtures, e.g. shared specs import the i18n JSON from core
  ignores: ['**/*.spec.ts'],
}))

// A feature imports its own files by `@/features/<name>/...` (`../` is banned), so each feature
// gets NO_FEATURE_INTERNALS with its own folder carved out. Written out, not with
// restrictImports, which would add the uncarved ban back.
const featureNames = readdirSync(new URL('./src/app/features', import.meta.url), {
  withFileTypes: true,
})
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)

const ownFeatureConfigs = featureNames.map((name) => ({
  files: [`src/app/features/${name}/**/*.ts`],
  rules: {
    [RESTRICTED_IMPORTS]: [
      'error',
      {
        patterns: [
          { ...NO_FEATURE_INTERNALS, group: ['@/features/*/*', `!@/features/${name}/**`] },
          NO_PARENT_RELATIVE,
          layerBan('features', ['layout', 'sheets']),
        ],
      },
    ],
  },
}))

// Folder per component (AGENTS.md §2): a component in `layout/`, `sheets/` or `form/` lives in
// `<root>/<name>/<name>.ts`, a routed page in `pages/<name>/<name>.ts`, the shape
// `ng g c <path>/<name>` writes. Files in a
// page folder other than the page itself are its own child components, so only the page's own
// name is checked there; spec test hosts are skipped.
/** @type {import('eslint').Rule.RuleModule} */
const componentFolderRule = {
  meta: {
    type: 'problem',
    messages: {
      folder:
        "Component file '{{name}}.ts' must live in its own folder: {{root}}/{{name}}/{{name}}.ts",
    },
    schema: [
      {
        type: 'object',
        properties: { root: { type: 'string' }, sameName: { type: 'boolean' } },
        additionalProperties: false,
      },
    ],
  },
  create(context) {
    const { root, sameName = true } = context.options[0] ?? {}
    const parts = context.filename.replaceAll('\\', '/').split('/')
    const name = (parts.at(-1) ?? '').replace(/\.ts$/, '')
    const dir = parts.at(-2)
    const misplaced = dir === root || (sameName && dir !== name)
    if (!misplaced) {
      return {}
    }
    return {
      /** @param {import('estree').Node & { expression?: import('estree').Expression }} node */
      Decorator(node) {
        const call = node.expression
        if (
          call?.type === 'CallExpression' &&
          call.callee.type === 'Identifier' &&
          call.callee.name === 'Component'
        ) {
          context.report({ node, messageId: 'folder', data: { name, root } })
        }
      },
    }
  },
}
const localPlugin = { rules: { 'component-folder': componentFolderRule } }

export default defineConfig(
  // ── Ignores ───────────────────────────────────────────────────────────────
  {
    ignores: [
      '.angular/**',
      'dist/**',
      'coverage/**',
      'node_modules/**',
      'playwright-report/**',
      'test-results/**',
      'eslint.config.mjs',
      // spartan/ui helm components: generated by `ng g @spartan-ng/cli:ui <name>` and kept as
      // the CLI writes them, so they can be regenerated or upgraded. Wrap them, don't edit them.
      'src/app/shared/ui/**',
    ],
  },

  // ── TypeScript ──────────────────────────────────────────────────────────────
  {
    files: ['**/*.ts'],
    extends: [
      eslint.configs.recommended,
      tseslint.configs.recommendedTypeChecked, // type-aware rules, same tier as the API
      tseslint.configs.stylistic,
      angular.configs.tsRecommended,
      prettier, // MUST be last: turns off ESLint rules that conflict with Prettier
    ],
    // Lints inline templates inside @Component({ template: `...` }). Only spec test hosts still
    // have them; every app component uses a separate .html (AGENTS.md §3 Component files).
    processor: angular.processInlineTemplates,
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    plugins: {
      import: importPlugin,
      'unused-imports': unusedImports,
    },
    settings: {
      // Without the TS parser/extension settings + resolver, import-x can neither resolve `@/`
      // paths nor parse the imported .ts files, so graph rules like no-cycle silently pass.
      ...importPlugin.flatConfigs.typescript.settings,
      'import-x/resolver-next': [createTypeScriptImportResolver()],
    },
    // The API's baseline (api/eslint.config.mjs) where it fits a browser app; Node-only rules
    // (n/*, no-process-env) stay out
    rules: {
      // Correctness
      eqeqeq: 'error',
      curly: ['error', 'multi-line'],
      'no-eval': 'error',
      'no-async-promise-executor': 'error',
      'no-var': 'error',
      'prefer-const': 'error',
      '@typescript-eslint/no-floating-promises': 'error',
      '@typescript-eslint/no-misused-promises': 'error',
      '@typescript-eslint/only-throw-error': 'error',
      '@typescript-eslint/switch-exhaustiveness-check': [
        'error',
        { considerDefaultExhaustiveForUnions: true },
      ],
      '@typescript-eslint/no-explicit-any': 'error',
      // Static methods have no `this`, so `withMessage(Validators.required, …)` is safe
      '@typescript-eslint/unbound-method': ['error', { ignoreStatic: true }],
      '@typescript-eslint/no-non-null-assertion': 'warn',
      '@typescript-eslint/no-unnecessary-condition': 'warn',
      '@typescript-eslint/promise-function-async': 'warn',
      '@typescript-eslint/require-await': 'off',
      complexity: ['warn', { max: 15 }],

      // Members: private, or no modifier; readonly only on a CONST_CASE constant (AGENTS.md §3)
      '@typescript-eslint/explicit-member-accessibility': ['error', { accessibility: 'no-public' }],
      'no-restricted-syntax': [
        'error',
        {
          selector:
            ':matches(PropertyDefinition, MethodDefinition, AccessorProperty, TSParameterProperty)[accessibility="protected"]',
          message: 'No `protected`: use `private`, or no modifier when the template uses it.',
        },
        {
          selector: 'PropertyDefinition[readonly=true][key.name!=/^[A-Z][A-Z0-9_]*$/]',
          message: '`readonly` only on a CONST_CASE constant (`private readonly MAX_NAME = 50`).',
        },
      ],

      // Logging: console.warn / console.error only
      'no-console': ['error', { allow: ['warn', 'error'] }],

      // Imports
      // Safe with Angular DI because we only use inject(), never constructor tokens
      '@typescript-eslint/consistent-type-imports': [
        'error',
        { prefer: 'type-imports', fixStyle: 'separate-type-imports' },
      ],
      'import/consistent-type-specifier-style': ['error', 'prefer-top-level'],
      'import/no-duplicates': 'error',
      'import/order': importOrderRule,
      '@typescript-eslint/no-unused-vars': 'off', // handled by unused-imports (auto-fixable)
      'unused-imports/no-unused-imports': 'error',
      'unused-imports/no-unused-vars': [
        'warn',
        { varsIgnorePattern: '^_', argsIgnorePattern: '^_' },
      ],
      'import/no-cycle': 'error',
      'no-restricted-imports': 'off',
      [RESTRICTED_IMPORTS]: ['error', { patterns: ALWAYS_BANNED }],

      // Angular
      '@angular-eslint/prefer-standalone': 'error',
      // Signals are preferred, but signal fields are NOT marked readonly (team convention, see AGENTS.md §3)
      '@angular-eslint/prefer-signals': ['error', { preferReadonlySignalProperties: false }],
      '@angular-eslint/directive-selector': [
        'error',
        { type: 'attribute', prefix: 'app', style: 'camelCase' },
      ],
      '@angular-eslint/component-selector': [
        'error',
        { type: 'element', prefix: 'app', style: 'kebab-case' },
      ],
      // Every component is split into .ts / .html (/ .css), never an inline template or styles
      // (AGENTS.md §3 Component files). Spec files are exempt below: test hosts stay inline.
      '@angular-eslint/component-max-inline-declarations': ['error', { template: 0, styles: 0 }],
    },
  },

  // ── HTML templates ──────────────────────────────────────────────────────────
  {
    files: ['**/*.html'],
    extends: [angular.configs.templateRecommended, angular.configs.templateAccessibility],
    rules: {
      '@angular-eslint/template/elements-content': 'off',
      '@angular-eslint/template/prefer-control-flow': 'error',
      '@angular-eslint/template/prefer-self-closing-tags': 'error',
    },
  },

  // ── Shared form fields ──────────────────────────────────────────────────────
  // Labels get their `for` at runtime from spartan (BrnLabel reads the field's control id),
  // which the static a11y rule can't see. Every field still renders a linked <label>.
  {
    files: ['src/app/shared/components/form/**'],
    rules: {
      '@angular-eslint/template/label-has-associated-control': 'off',
    },
  },

  // ── Layer direction (layerConfigs; features get theirs in ownFeatureConfigs) ──
  ...layerConfigs,

  // ── Folder per component: layout/, sheets/, form/, pages/ (componentFolderRule)
  {
    files: ['src/app/layout/**/*.ts'],
    ignores: ['**/*.spec.ts'],
    plugins: { local: localPlugin },
    rules: { 'local/component-folder': ['error', { root: 'layout' }] },
  },
  {
    files: ['src/app/sheets/**/*.ts'],
    ignores: ['**/*.spec.ts'],
    plugins: { local: localPlugin },
    rules: { 'local/component-folder': ['error', { root: 'sheets' }] },
  },
  {
    files: ['src/app/shared/components/form/**/*.ts'],
    ignores: ['**/*.spec.ts'],
    plugins: { local: localPlugin },
    rules: { 'local/component-folder': ['error', { root: 'form' }] },
  },
  {
    files: ['src/app/features/*/pages/**/*.ts'],
    ignores: ['**/*.spec.ts'],
    plugins: { local: localPlugin },
    rules: { 'local/component-folder': ['error', { root: 'pages', sameName: false }] },
  },

  // ── A feature may import its own internals (see ownFeatureConfigs) ───────────
  ...ownFeatureConfigs,

  // ── Tests (relaxed for mocks/fixtures — mirrors the API) ────────────────────
  {
    files: ['**/*.spec.ts', '**/*.test.ts'],
    rules: {
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-non-null-assertion': 'off',
      'no-console': 'off',
      '@angular-eslint/component-max-inline-declarations': 'off',
    },
  }
)
