import { looksAdult } from './safety';

/** What others can see of a person: a username they chose, and a picture if they added one. Never their name, age or anything else. */
export type Face = { username: string; photo: string };

const TAKEN = /^(admin\w*|administrator|nirin\w*|support|help|official\w*|moderator|mod|staff|team|system|root|security|about|settings|api|me|you|everyone|nobody|anonymous|deleted|null|undefined)$/;
export const cleanUsername = (raw: unknown) => String(raw ?? '').normalize('NFKC').trim().replace(/^@/, '').toLowerCase().slice(0, 40);
/** What is wrong with a username, or null. Whether someone else has it is checked separately. */
export function usernameProblem(u: string): string | null {
  if (!u) return 'Choose a username';
  if (u.length < 3 || u.length > 20) return 'Use 3 to 20 characters';
  if (!/^[a-z][a-z0-9_]*$/.test(u)) return 'Start with a letter. Use only letters, numbers and _';
  if (TAKEN.test(u) || looksAdult(u, u.replace(/[\d_]+/g, ' '))) return 'That username is not available';
  return null;
}

const MOST = 150_000;
/**
 * Checks that an upload really is a small JPEG, and removes everything in it that is not the picture. Photos from phones carry the place they were taken.
 * The app sends a shrunken copy, but anyone can send anything.
 */
export function cleanJpeg(raw: Buffer): Buffer | null {
  if (raw.length < 200 || raw.length > MOST || raw[0] !== 0xff || raw[1] !== 0xd8) return null;
  const keep: Buffer[] = [raw.subarray(0, 2)];
  let at = 2, sized = false;
  while (at + 4 <= raw.length) {
    if (raw[at] !== 0xff) return null;
    const kind = raw[at + 1], end = at + 2 + raw.readUInt16BE(at + 2);
    if (end > raw.length || end < at + 4) return null;
    if (kind === 0xda) return sized ? Buffer.concat([...keep, raw.subarray(at)]) : null; // the picture itself starts here
    if (kind >= 0xc0 && kind <= 0xc2) {
      if (end < at + 9) return null;
      const h = raw.readUInt16BE(at + 5), w = raw.readUInt16BE(at + 7);
      if (!h || !w || h > 1024 || w > 1024) return null;
      sized = true;
    }
    const aside = (kind >= 0xe1 && kind <= 0xef && kind !== 0xee) || kind === 0xfe; // camera details, comments
    if (!aside) keep.push(raw.subarray(at, end));
    at = end;
  }
  return null;
}
