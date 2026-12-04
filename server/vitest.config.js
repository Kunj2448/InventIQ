const { defineConfig } = require('vitest/config');

module.exports = defineConfig({
  test: {
    environment: 'node',
    globals: false,
    globalSetup: ['./tests/setupReplSet.js'],
    testTimeout: 30000,
    hookTimeout: 30000,
    fileParallelism: false,
  },
});
