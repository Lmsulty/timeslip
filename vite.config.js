import { defineConfig } from 'vite';

// GitHub Pages serves the game from https://lmsulty.github.io/timeslip/,
// so the built files need to know they live under /timeslip/.
// "npm run dev" keeps using "/" so localhost works exactly like before.
export default defineConfig(({ command }) => ({
  base: command === 'build' ? '/timeslip/' : '/',
}));
