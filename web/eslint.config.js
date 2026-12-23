// Contrôle du front : erreurs de TypeScript et d'Angular, accessibilité des gabarits. La mise en forme est à Prettier.
const eslint = require('@eslint/js');
const { defineConfig } = require('eslint/config');
const angular = require('angular-eslint');
const tseslint = require('typescript-eslint');

module.exports = defineConfig([
  { ignores: ['dist/', '.angular/', 'node_modules/', 'scripts/', '*.config.js'] },
  {
    files: ['src/**/*.ts'],
    extends: [
      eslint.configs.recommended,
      tseslint.configs.recommended,
      angular.configs.tsRecommended,
    ],
    processor: angular.processInlineTemplates,
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      // « tout sauf cette clé » : ({ [id]: _, ...others }) => others
      '@typescript-eslint/no-unused-vars': ['error', { ignoreRestSiblings: true }],
    },
  },
  {
    files: ['src/app/**/*.html'],
    extends: [angular.configs.templateRecommended, angular.configs.templateAccessibility],
    rules: {
      '@angular-eslint/template/no-any': 'error',
    },
  },
]);
