import { docker, gates } from './compose.mjs';

// Em Ctrl+C o processo segue até o `finally`, para não deixar container para trás.
let interrupted = false;
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    interrupted = true;
  });
}

let code = 1;
try {
  code = await docker([...gates, 'build', 'gates']);
  if (code === 0 && !interrupted) {
    code = await docker([...gates, 'run', '--rm', 'gates']);
  }
} finally {
  const downCode = await docker([...gates, 'down', '-v', '--remove-orphans']);
  process.exitCode = interrupted ? 130 : code || downCode;
}
