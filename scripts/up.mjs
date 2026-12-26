import { docker, port, product } from './compose.mjs';

const code = await docker([...product, 'up', '-d', '--build', '--wait']);
if (code === 0) {
  console.log(`Catraca no ar em http://localhost:${port}`);
} else {
  await docker([...product, 'logs', '--tail', '50']);
}
process.exitCode = code;
