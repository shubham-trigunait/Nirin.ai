import { q } from './db';
import { invent } from './names';
import { usernameProblem } from './username';
export { cleanUsername, usernameProblem } from './username';

/** What others can see of a person: a username they chose, and a picture if they added one. Never their name, age or anything else. */
export type Face = { username: string; photo: string };

/** Gives someone a made-up username if they have none. What they chose themselves is never touched. */
export async function named(id: string): Promise<string> {
  for (let i = 0; i < 12; i++) {
    const u = invent(); if (usernameProblem(u)) continue;
    await q('update users set username=$2 where id=$1 and username is null and not exists (select 1 from users where lower(username)=$2)', [id, u]).catch(() => { /* someone took it at that moment: try another */ });
    const [now] = await q<{ username: string | null }>('select username from users where id=$1', [id]); if (!now || now.username) return now?.username ?? '';
  }
  return '';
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
