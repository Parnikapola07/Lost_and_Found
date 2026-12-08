import firebaseRulesPlugin from '@firebase/eslint-plugin-security-rules';

export default [
  {
    ignores: [
      'dist/**/*',
      'coverage/**/*',
      'node_modules/**/*',
      '.gmp_cache/**/*',
      '.playwright-cli/**/*',
      '**/*.ts',
      '**/*.tsx',
    ],
  },
  firebaseRulesPlugin.configs['flat/recommended'],
];
