import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';

const eslintConfig = [
  ...nextVitals,
  ...nextTs,
  {
    ignores: [
      '.next/**',
      'out/**',
      'build/**',
      'next-env.d.ts',
      'playwright-report/**',
      'test-results/**',
    ],
  },
  {
    files: ['**/*.ts', '**/*.tsx'],
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      'no-restricted-properties': [
        'error',
        {
          object: 'process',
          property: 'env',
          message: 'Read process.env only inside src/lib/env.ts.',
        },
      ],
    },
  },
  {
    files: ['src/lib/env.ts', 'scripts/check-env.ts', 'tests/**/*.ts'],
    rules: {
      'no-restricted-properties': 'off',
    },
  },
];

export default eslintConfig;
