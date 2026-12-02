import { build, context } from 'esbuild';

const common = { bundle: true, format: 'iife', target: 'es2022', minify: false, logLevel: 'info' };
const jobs = [
  { entryPoints: ['src/shell/entry.js'], outfile: 'public/shell.js' },
  { entryPoints: ['src/render/sw.js'], outfile: 'public/render/sw.js' },
];

if (process.argv.includes('--watch')) {
  for (const j of jobs) await (await context({ ...common, ...j })).watch();
} else {
  for (const j of jobs) await build({ ...common, ...j });
}
