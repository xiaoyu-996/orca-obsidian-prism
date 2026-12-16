#!/usr/bin/env node
// CLI wrapper for @orca-prism/companion.

import { runCli } from '../src/index.mjs';

runCli(process.argv.slice(2)).then(
  (code) => {
    const argv = process.argv.slice(2);
    const isWatch = argv.includes('--watch') || argv.includes('--daemon') || (!argv.includes('--check') && !argv.includes('--once') && !argv.includes('--remove') && !argv.includes('--teardown') && !argv.includes('--help') && !argv.includes('-h'));
    if (!isWatch && typeof code === 'number') {
      process.exit(code);
    }
  },
  (err) => {
    process.stderr.write(`[orca-prism-companion] fatal: ${err?.message || err}\n`);
    process.exit(1);
  }
);
