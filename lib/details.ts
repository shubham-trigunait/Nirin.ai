import { cleanUsername, usernameProblem } from './username';

export const GENDERS: Record<string, string> = { female: 'Female', male: 'Male', other: 'Another gender', unsaid: 'Prefer not to say' };
/** India's data protection law treats everyone under 18 as a child and bars tracking them, which a personal feed does. */
export const MIN_AGE = 18;
export type Details = { name: string; gender: string; born: string; username: string };

export function age(born: string, today = new Date()): number {
  const [y, m, d] = born.split('-').map(Number), now = [today.getUTCFullYear(), today.getUTCMonth() + 1, today.getUTCDate()];
  return now[0] - y - (now[1] < m || (now[1] === m && now[2] < d) ? 1 : 0);
}
const real = (s: string) => /^\d{4}-\d\d-\d\d$/.test(s) && !Number.isNaN(+new Date(`${s}T00:00:00Z`)) && new Date(`${s}T00:00:00Z`).toISOString().startsWith(s);

/** Checks what someone entered. Gives back clean details, or what to fix. */
export function check(b: any): { ok: Details } | { error: string; young?: true } {
  const name = String(b?.name ?? '').replace(/[\p{C}<>]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 80);
  if (!name) return { error: 'Enter your name' };
  const username = cleanUsername(b?.username), wrong = usernameProblem(username);
  if (wrong) return { error: wrong };
  const gender = String(b?.gender ?? ''); // optional, and asked for only in Settings
  if (gender && !Object.hasOwn(GENDERS, gender)) return { error: 'Choose a gender, or Prefer not to say' };
  const born = String(b?.born ?? '');
  if (!real(born) || age(born) < 0 || age(born) > 120) return { error: 'Enter your date of birth' };
  if (age(born) < MIN_AGE) return { error: `Accounts are for people aged ${MIN_AGE} and over`, young: true };
  return { ok: { name, gender, born, username } };
}
