// Starts the Express API and the Vite dev server together: `npm run dev` from the repository root.
// Plain Node (no extra dependency). Ctrl+C stops both.
const { spawn } = require('node:child_process');
const path = require('node:path');

const run = (name, dir) => {
  const child = spawn('npm', ['run', 'dev'], {
    cwd: path.join(__dirname, '..', dir),
    stdio: 'inherit',
    shell: true, // required for npm.cmd on Windows
  });
  child.on('exit', (code) => {
    if (code) console.error(`[${name}] exited with code ${code}`);
    process.exit(code ?? 0);
  });
  return child;
};

const children = [run('backend', 'backend'), run('frontend', 'frontend')];
const stop = () => children.forEach((c) => c.kill());
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
process.on('exit', stop);
