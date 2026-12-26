import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Some tests play many thousands of games, and others wait for a browser.
    testTimeout: 60_000,
    hookTimeout: 60_000,
    // First the calculations, which take every processor, and only then the games in Chrome.
    projects: [
      { extends: true, test: { name: 'rules', include: ['src/**/*.test.ts'], sequence: { groupOrder: 1 } } },
      { extends: true, test: { name: 'page', include: ['tests/play.test.ts'], sequence: { groupOrder: 2 }, maxConcurrency: 3 } },
      { extends: true, test: { name: 'languages', include: ['tests/languages.test.ts'], sequence: { groupOrder: 2 }, maxConcurrency: 5 } },
    ],
  },
});
