import { createHash, randomUUID } from 'node:crypto';
import type { NextRequest, NextResponse } from 'next/server';
import { q } from './db';
import { signInReady } from './ways';
import { answer, GOALS, type Answers } from './persona';

export const COOKIE = 'sift_visitor';
export const valid = (v?: string) => (v && /^[\da-f-]{36}$/.test(v) ? v : '');
export type Profile = { started: boolean; topics: number[]; answers: Answers; goals: Record<string, number[]>; /** When each topic was added after the first choice, by ID. */ added?: Record<string, string> };

const parse = (s: string | undefined, fallback: any) => { try { return JSON.parse(s ?? '') ?? fallback; } catch { return fallback; } };
export async function profile(visitor: string): Promise<Profile> {
  const [r] = visitor ? await q('select topics, answers, goals, added from profiles where visitor=$1', [visitor]) : [];
  return { started: !!r, topics: parse(r?.topics, []), answers: parse(r?.answers, {}), goals: parse(r?.goals, {}), added: parse(r?.added, {}) };
}
export async function save(visitor: string, p: Profile) {
  await q(`insert into profiles (visitor, topics, answers, goals, added) values ($1,$2,$3,$4,$5)
    on conflict (visitor) do update set topics=excluded.topics, answers=excluded.answers, goals=excluded.goals, added=excluded.added, updated_at=now()`,
    [visitor, JSON.stringify(p.topics), JSON.stringify(p.answers), JSON.stringify(p.goals), JSON.stringify(p.added ?? {})]);
}
export const SESSION = 'nirin_session';
export const hash = (s: string) => createHash('sha256').update(s).digest('hex');
export const cookieOptions = (days: number) => ({ httpOnly: true, sameSite: 'lax' as const, secure: process.env.NODE_ENV === 'production' && !process.env.INSECURE_COOKIES, maxAge: days * 86400, path: '/' });
/** joined: signing up is finished, which includes a username. */
export type User = { id: string; name: string; joined: boolean; username: string; photo: string };
type Jar = { get(name: string): { value: string } | undefined };

/** Who is asking: a signed-in person, or this browser's anonymous ID. An ID that belongs to an account only works through a session. */
export async function who(jar: Jar): Promise<{ id: string; user: User | null }> {
  const token = jar.get(SESSION)?.value;
  if (token && /^[\w-]{43}$/.test(token)) {
    const [u] = await q<User>(`select u.id, u.name, (u.joined_at is not null and u.username is not null) as joined, coalesce(u.username, '') as username, u.photo from sessions s join users u on u.id = s.user_id where s.token=$1 and s.expires_at > now()`, [hash(token)]);
    if (u) return { id: u.id, user: u };
  }
  const anon = valid(jar.get(COOKIE)?.value);
  if (anon && (await q('select 1 from users where id=$1', [anon])).length) return { id: '', user: null };
  return { id: anon, user: null };
}
/** Nirin is for people who have signed up. Gives the refusal for everyone else, or null. Without any way to sign in, such as on a developer's computer, it stays open. */
export async function member(req: NextRequest): Promise<NextResponse | null> {
  if (!signInReady()) return null;
  return (await who(req.cookies)).user?.joined ? null : Response.json({ error: 'Sign up or sign in first' }, { status: 401 }) as NextResponse;
}
/** The shared topics and the ones this person added. */
export const topicIds = async (visitor: string) => (await q<{ id: number }>('select id from topics where owner is null or owner=$1 order by id', [visitor || null])).map((t) => t.id);

/** As above, but gives newcomers an ID, and a function that sets its cookie. The ID is random and holds nothing about them. */
export async function identify(req: NextRequest): Promise<{ id: string; user: User | null; remember: <T extends NextResponse>(res: T) => T }> {
  const { id: had, user } = await who(req.cookies), id = had || randomUUID();
  return { id, user, remember: (res) => { if (!had) res.cookies.set(COOKIE, id, cookieOptions(365)); return res; } };
}

/** Applies one change sent by the app. Only known options are accepted, so nothing typed by hand can be stored. */
export function change(p: Profile, b: any, topicIds: number[]): string | null {
  if (Array.isArray(b.topics)) {
    const t = topicIds.filter((id) => b.topics.includes(id));
    if (!t.length) return 'Choose at least one topic';
    const had = p.topics.length ? p.topics : topicIds, was = p.added ?? {};
    if (p.started) p.added = Object.fromEntries(t.filter((id) => !had.includes(id) || was[id]).map((id) => [id, was[id] ?? new Date().toISOString()]));
    p.topics = t.length === topicIds.length ? [] : t;
  }
  if (b.question !== undefined) {
    if (b.answer === null) delete p.answers[String(b.question)];
    else {
      const a = typeof b.question === 'string' ? answer(b.question, b.answer) : null;
      if (!a) return 'Unknown answer';
      p.answers[b.question] = a;
    }
  }
  if (b.goal !== undefined) {
    if (!GOALS.some((g) => g.id === b.goal)) return 'Unknown goal';
    if (b.done === null) delete p.goals[b.goal];
    else p.goals[b.goal] = (Array.isArray(b.done) ? b.done : []).filter((n: unknown) => [0, 1, 2].includes(n as number));
  }
  return null;
}

export const callbackUrl = (req: NextRequest) => `${process.env.SITE_URL?.replace(/\/$/, '') || req.nextUrl.origin}/api/connect/youtube/callback`;
