import js from '@eslint/js'
import globals from 'globals'
import tseslint from 'typescript-eslint'

export default tseslint.config(
  { ignores: ['dist/**', 'node_modules/**', 'coverage/**', 'test-results/**', 'brand-book/**', 'email-previews/**', 'src/lib/database.types.ts', 'public/brand-book/**/*.min.js', 'public/brand-book/**/*.d.ts'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  { files: ['src/**/*.{ts,tsx}'], languageOptions: { globals: globals.browser } },
  { files: ['*.{js,ts}', 'scripts/*.ts'], languageOptions: { globals: globals.node } },
  // The public speaker nomination page: plain browser scripts (classic scripts, not modules).
  { files: ['public/nominate/*.js'], languageOptions: { globals: globals.browser, sourceType: 'script' } },
  // The public brand book (/brand-book/): plain browser scripts generated from brand-book/ by its tools.
  { files: ['public/brand-book/**/*.js'], languageOptions: { globals: globals.browser, sourceType: 'script' },
    // Hand-written reference scripts for the event site, kept dependency-free and copy-pasteable: style rules only.
    rules: { '@typescript-eslint/no-unused-vars': 'off', 'no-empty': 'off', '@typescript-eslint/no-unused-expressions': 'off', 'no-useless-assignment': 'off', 'no-prototype-builtins': 'off' } },
  {
    files: ['scripts/*.cjs', 'scripts/{privacy,backup,restore,archive}/*.cjs'],
    languageOptions: { globals: { ...globals.node, ...globals.browser } },
    rules: { '@typescript-eslint/no-require-imports': 'off' },
  },
)
