import { after } from 'next/server';

/** Runs something once the reply has been sent. Tests call routes without a server, where there is no "after". */
export function later(what: string, job: () => Promise<unknown>): void {
  try { after(() => job().catch((e) => console.error(what, (e as Error).message))); } catch { /* not inside a request */ }
}
