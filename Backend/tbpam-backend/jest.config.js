export default {
  testEnvironment: 'node',

  globalSetup: '<rootDir>/__tests__/helpers/globalSetup.js',
  globalTeardown: '<rootDir>/__tests__/helpers/globalTeardown.js',

  testMatch: ['**/__tests__/**/*.test.js', '**/?(*.)+(spec|test).js'],
  testPathIgnorePatterns: ['/node_modules/', '/__tests__/helpers/'],

  collectCoverage: process.env.COVERAGE === '1',
  coverageDirectory: 'coverage',
  coverageReporters: ['text', 'lcov', 'html'],
  collectCoverageFrom: [
    'src/**/*.js',
    '!src/config/**',
    '!src/constants/**',
    '!**/node_modules/**',
  ],

  clearMocks: true,
  verbose: true,
  forceExit: true,

  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
  },

  testTimeout: 30000,
};
