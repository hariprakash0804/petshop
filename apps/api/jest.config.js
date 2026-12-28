/** @type {import('jest').Config} */
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/tests'],
  testMatch: ['**/*.test.ts'],
  moduleNameMapper: {
    '^@petshop/shared$': '<rootDir>/../../packages/shared/src/index.ts',
  },
  clearMocks: true,
  testTimeout: 30000,
};
