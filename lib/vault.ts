import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto';

/** Encrypts connections before they reach the database. The key comes from CRON_SECRET, so a copy of the database alone is useless. */
const key = () => Buffer.from(hkdfSync('sha256', process.env.CRON_SECRET ?? '', 'nirin', 'connections-v1', 32));
export const vaultReady = () => (process.env.CRON_SECRET ?? '').length >= 16;

export function seal(text: string): string {
  const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', key(), iv);
  return Buffer.concat([iv, c.update(text, 'utf8'), c.final(), c.getAuthTag()]).toString('base64url');
}
export function unseal(sealed: string): string {
  const b = Buffer.from(sealed, 'base64url'), d = createDecipheriv('aes-256-gcm', key(), b.subarray(0, 12));
  d.setAuthTag(b.subarray(-16));
  return d.update(b.subarray(12, -16), undefined, 'utf8') + d.final('utf8');
}
