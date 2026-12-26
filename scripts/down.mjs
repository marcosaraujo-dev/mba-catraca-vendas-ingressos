import { docker, gates, product } from './compose.mjs';

// O volume do banco do produto é preservado; o dos gates é descartável.
const productCode = await docker([...product, 'down', '--remove-orphans']);
const gatesCode = await docker([...gates, 'down', '-v', '--remove-orphans']);
process.exitCode = productCode || gatesCode;
