const { spawn } = require('child_process');

const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;

const electronBinary = require('electron');
const child = spawn(electronBinary, ['.'], {
  cwd: __dirname,
  env,
  stdio: 'inherit',
});

child.on('close', (code) => {
  process.exit(code ?? 0);
});
