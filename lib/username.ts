import { looksAdult } from './safety';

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
