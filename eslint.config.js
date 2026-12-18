import js from '@eslint/js';
import pluginVue from 'eslint-plugin-vue';
import { defineConfigWithVueTs, vueTsConfigs } from '@vue/eslint-config-typescript';
import globals from 'globals';

export default defineConfigWithVueTs(
  { ignores: ['dist', 'coverage', 'node_modules', 'src/shared/api/schema.d.ts', 'legacy/src'] },
  js.configs.recommended,
  pluginVue.configs['flat/recommended'],
  vueTsConfigs.recommended,
  {
    languageOptions: { globals: { ...globals.browser } },
    rules: {
      // v-html dilarang: sumber XSS utama di aplikasi lama (innerHTML) — rekomendasi S-03
      'vue/no-v-html': 'error',
      'vue/multi-word-component-names': 'off',
      'vue/max-attributes-per-line': 'off',
      'vue/html-self-closing': 'off',
      // format diurus Prettier
      'vue/html-indent': 'off',
      'vue/html-closing-bracket-newline': 'off',
      'vue/singleline-html-element-content-newline': 'off',
      'vue/multiline-html-element-content-newline': 'off',
      'no-restricted-properties': [
        'error',
        {
          object: 'localStorage',
          property: 'setItem',
          message: 'Jangan simpan token/data pribadi di localStorage; pakai helper ls di store bila memang perlu.',
        },
      ],
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
    },
  },
  { files: ['src/features/auth/store.ts', 'test/**'], rules: { 'no-restricted-properties': 'off' } },
  { files: ['vite.config.ts', 'eslint.config.js', 'scripts/**'], languageOptions: { globals: globals.node } },
  // jembatan UI lama: skrip klasik di halaman lama; localStorage hanya berisi penanda "cookie"
  {
    files: ['legacy/bridge.js'],
    languageOptions: { sourceType: 'script', globals: globals.browser },
    rules: { 'no-restricted-properties': 'off', 'no-empty': ['error', { allowEmptyCatch: true }] },
  },
);
