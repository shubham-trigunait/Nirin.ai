import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto';

/** Encrypts connections before they reach the database. The key comes from CRON_SECRET, so a copy of the database alone is useless. */
const key = () => Buffer.from(hkdfSync('sha256', process.env.CRON_SECRET ?? '', 'nirin', 'connections-v1', 32));
export const vaultReady = () => (process.env.CRON_SECRET ?? '').length >= 16;

/** 'owner' is the connection's ID. A sealed value copied onto another person's row will not open. */
export function seal(text: string, owner: string): string {
  const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', key(), iv);
  c.setAAD(Buffer.from(owner));
  return 'v2.' + Buffer.concat([iv, c.update(text, 'utf8'), c.final(), c.getAuthTag()]).toString('base64url');
}
export const isOld = (sealed: string) => !sealed.startsWith('v2.');
export function unseal(sealed: string, owner: string): string {
  const old = isOld(sealed), b = Buffer.from(old ? sealed : sealed.slice(3), 'base64url'), d = createDecipheriv('aes-256-gcm', key(), b.subarray(0, 12), { authTagLength: 16 });
  if (!old) d.setAAD(Buffer.from(owner));
  d.setAuthTag(b.subarray(-16));
  return d.update(b.subarray(12, -16), undefined, 'utf8') + d.final('utf8');
}
