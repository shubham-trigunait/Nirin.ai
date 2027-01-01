import { randomUUID } from 'node:crypto';
import type { NextRequest, NextResponse } from 'next/server';
import { q } from './db';
import { GOALS, option, type Answers } from './persona';

export const COOKIE = 'sift_visitor';
export const valid = (v?: string) => (v && /^[\da-f-]{36}$/.test(v) ? v : '');
export type Profile = { started: boolean; topics: number[]; answers: Answers; goals: Record<string, number[]> };

const parse = (s: string | undefined, fallback: any) => { try { return JSON.parse(s ?? '') ?? fallback; } catch { return fallback; } };
export async function profile(visitor: string): Promise<Profile> {
  const [r] = visitor ? await q('select topics, answers, goals from profiles where visitor=$1', [visitor]) : [];
  return { started: !!r, topics: parse(r?.topics, []), answers: parse(r?.answers, {}), goals: parse(r?.goals, {}) };
}
export async function save(visitor: string, p: Profile) {
  await q(`insert into profiles (visitor, topics, answers, goals) values ($1,$2,$3,$4)
    on conflict (visitor) do update set topics=excluded.topics, answers=excluded.answers, goals=excluded.goals, updated_at=now()`,
    [visitor, JSON.stringify(p.topics), JSON.stringify(p.answers), JSON.stringify(p.goals)]);
}
/** Returns the visitor's ID, and a function that sets the cookie if they are new. The ID is random and holds nothing about them. */
export function identify(req: NextRequest): { id: string; remember: <T extends NextResponse>(res: T) => T } {
  const had = valid(req.cookies.get(COOKIE)?.value);
  const id = had || randomUUID();
  return { id, remember: (res) => {
    if (!had) res.cookies.set(COOKIE, id, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production' && !process.env.INSECURE_COOKIES, maxAge: 365 * 86400, path: '/' });
    return res;
  } };
}

/** Applies one change sent by the app. Only known options are accepted, so nothing typed by hand can be stored. */
export function change(p: Profile, b: any, topicIds: number[]): string | null {
  if (Array.isArray(b.topics)) {
    const t = topicIds.filter((id) => b.topics.includes(id));
    if (!t.length) return 'Choose at least one topic';
    p.topics = t.length === topicIds.length ? [] : t;
  }
  if (b.question !== undefined) {
    if (b.answer === null) delete p.answers[String(b.question)];
    else if (typeof b.question === 'string' && typeof b.answer === 'string' && option(b.question, b.answer)) p.answers[b.question] = b.answer;
    else return 'Unknown answer';
  }
  if (b.goal !== undefined) {
    if (!GOALS.some((g) => g.id === b.goal)) return 'Unknown goal';
    if (b.done === null) delete p.goals[b.goal];
    else p.goals[b.goal] = (Array.isArray(b.done) ? b.done : []).filter((n: unknown) => [0, 1, 2].includes(n as number));
  }
  return null;
}

export const callbackUrl = (req: NextRequest) => `${process.env.SITE_URL?.replace(/\/$/, '') || req.nextUrl.origin}/api/connect/youtube/callback`;
