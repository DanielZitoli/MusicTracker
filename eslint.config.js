import js from '@eslint/js';
import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['dist', 'coverage'] },
  js.configs.recommended,
  tseslint.configs.recommended,
  reactHooks.configs.flat.recommended,
  {
    // Architecture rule 6: domain code is plain TypeScript.
    files: ['src/domain/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: ['react', 'react-*', '@reduxjs/*', '@supabase/*', '@mui/*'] },
      ],
    },
  },
  {
    // Architecture rule 7: only <SongTable> may use the table libraries.
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/components/SongTable/**', 'src/domain/**'],
    rules: {
      'no-restricted-imports': ['error', { patterns: ['@tanstack/*'] }],
    },
  },
);
