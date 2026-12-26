import { randomUUID } from 'node:crypto';

/** IDs gerados pela aplicação com prefixo (`usr_`, `evt_`, `tkt_`). */
export const newId = (prefix: string): string => `${prefix}_${randomUUID().replaceAll('-', '')}`;
