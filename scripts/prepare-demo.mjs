import { copyFile } from 'node:fs/promises';

// The docs sandbox always runs the same IIFE that will ship on npm.
await copyFile(
  new URL('../packages/optik/dist/optik.global.js', import.meta.url),
  new URL('../docs/public/optik.global.js', import.meta.url),
);
await copyFile(
  new URL('../packages/ui/src/metrics.css', import.meta.url),
  new URL('../docs/public/optik-metrics.css', import.meta.url),
);
