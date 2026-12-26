// Utilitários dos scripts de ambiente. Somente APIs do Node (compatível com Node 18).
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const root = fileURLToPath(new URL('..', import.meta.url));
export const project = process.env.CATRACA_PROJECT || 'catraca';
export const port = process.env.CATRACA_PORT || '8080';

export const product = ['compose', '-p', project, '-f', 'compose.yaml'];
export const gates = ['compose', '-p', `${project}-gates`, '-f', 'compose.gates.yaml'];

/** Executa `docker` sem shell e resolve com o código de saída. */
export function docker(args) {
  return new Promise((resolve) => {
    const child = spawn('docker', args, { cwd: root, stdio: 'inherit' });
    child.on('error', (error) => {
      console.error(`Não foi possível executar o docker: ${error.message}`);
      resolve(1);
    });
    child.on('close', (code) => resolve(code ?? 1));
  });
}
