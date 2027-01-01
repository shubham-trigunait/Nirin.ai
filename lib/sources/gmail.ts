import { getJson } from '../http';
import { clip, decode, drop, dropComments, plain, safeUrl } from '../text';
import type { Candidate } from '../types';

const API = 'https://gmail.googleapis.com/gmail/v1/users/me';
const call = (path: string, params: [string, string][], token: string) => getJson(`${API}/${path}?${new URLSearchParams(params)}`, { authorization: `Bearer ${token}` });
export type Letter = Candidate & { message: string; sender: string };

/** Mail from a list that is about the person's own affairs, not something to learn from. */
const PERSONAL = /\b(otp|one[- ]time|verif(y|ication)|password|passcode|security alert|sign[- ]?in|log[- ]?in|invoice|receipt|payment|refund|statement|transaction|debited|credited|due date|bill|order(ed)?|shipped|deliver(y|ed)|booking|reservation|ticket|itinerary|boarding|appointment|prescription|lab results?|application (received|status)|interview|salary|payslip|renewal|expir(es|ing|ed)|your account|% off|sale ends|coupon|cashback|cart)\b/i;
const SMALL_PRINT = /unsubscribe|view (this email )?(in|on) (your |the )?(browser|web)|manage (your )?(subscription|preferences)|privacy policy|all rights reserved|©|forwarded this email|read in app|sent to you because/i;

export const isLetter = (h: Record<string, string>) => (!!h['list-unsubscribe'] || !!h['list-id']) && !PERSONAL.test(h.subject ?? '') && !/^(auto-generated|auto-replied)/i.test(h['auto-submitted'] ?? '');

export function sender(from: string): { name: string; address: string } {
  const m = /^\s*"?([^"<]*?)"?\s*<([^<>\s]+@[^<>\s]+)>\s*$/.exec(from), address = (m?.[2] ?? from).trim().toLowerCase().slice(0, 200);
  return { name: clip(decode(m?.[1] ?? '').trim() || address.split('@')[0], 80), address };
}

/** Only Substack gives each letter a public address that holds nothing personal. Everything else opens in Gmail. */
export function publicPage(listPost: string, html: string): string | null {
  for (const m of [...listPost.matchAll(/<(https:\/\/[^>]+)>/g), ...html.matchAll(/href="(https:\/\/[^"]+)"/g)]) {
    const u = safeUrl(decode(m[1])); if (!u) continue;
    const { hostname, pathname } = new URL(u), open = /^\/pub\/([\w-]+)\/p\/([\w-]+)/.exec(pathname);
    if (hostname === 'open.substack.com' && open) return `https://${open[1]}.substack.com/p/${open[2]}`;
    if (/^[\w-]+\.substack\.com$/.test(hostname) && /^\/p\/[\w-]+\/?$/.test(pathname)) return `https://${hostname}${pathname.replace(/\/$/, '')}`;
  }
  return null;
}

function part(p: any, type: string): string {
  if (p?.mimeType === type && p.body?.data && !p.filename) return Buffer.from(p.body.data, 'base64url').toString('utf8');
  for (const c of p?.parts ?? []) { const t = part(c, type); if (t) return t; }
  return '';
}
/** The sentences of a letter, without menus, buttons and small print. */
export function letterText(html: string, text = ''): string {
  const body = html ? drop(drop(dropComments(html.slice(0, 1_000_000)), 'script|style|head|title'), /<([a-z][a-z\d]*)\b[^<>]{0,1000}?display:\s{0,3}none/gi).replace(/<\/(p|div|td|tr|li|h[1-6]|blockquote)>|<br\s*\/?>/gi, '\n') : text;
  return body.split('\n').map((l) => plain(l).replace(/[\u200b-\u200f\u034f\u00ad\ufeff]/g, '').trim()).filter((l) => l.length > 40 && !SMALL_PRINT.test(l)).join('\n').slice(0, 16_000);
}

export const inbox = async (token: string): Promise<string> => String((await call('profile', [], token)).emailAddress ?? '').toLowerCase();

/**
 * Newsletters that arrived since a date. Headers are read first, and the text only of mail that came from a mailing list
 * and does not look like a receipt, code or booking. Ordinary mail is never opened.
 */
export async function letters(token: string, address: string, since: Date, skip: { messages: Set<string>; senders: Set<string> }, most = 25): Promise<Letter[]> {
  const list = await call('messages', [['q', `after:${Math.floor(+since / 1000)} unsubscribe -in:sent -in:drafts -in:chats`], ['maxResults', '100']], token);
  const queue: string[] = (list.messages ?? []).map((m: any) => m.id).filter((id: string) => !skip.messages.has(id)), out: Letter[] = [];
  await Promise.all(Array.from({ length: 5 }, async () => {
    for (let id = queue.shift(); id && out.length < most; id = queue.shift()) {
      const head = await call(`messages/${id}`, [['format', 'metadata'], ...['From', 'Subject', 'List-Unsubscribe', 'List-Id', 'List-Post', 'Auto-Submitted'].map((h): [string, string] => ['metadataHeaders', h])], token);
      const h = Object.fromEntries((head.payload?.headers ?? []).map((x: any) => [x.name.toLowerCase(), String(x.value).slice(0, 2000)])), from = sender(h.from ?? '');
      if (!isLetter(h) || skip.senders.has(from.address)) continue;
      const full = await call(`messages/${id}`, [['format', 'full']], token), html = part(full.payload, 'text/html'), body = letterText(html, part(full.payload, 'text/plain'));
      if (body.length < 800) continue; // a notice, not something to read
      out.push({ message: id, sender: from.address, platform: 'email', format: 'article', embedId: null, thumb: null, creator: from.name, creatorUrl: null,
        url: publicPage(h['list-post'] ?? '', html) ?? `https://mail.google.com/mail/?authuser=${encodeURIComponent(address)}#all/${id}`,
        title: clip(plain(h.subject ?? '') || from.name, 200), excerpt: clip(body.replace(/\n/g, ' '), 280), publishedAt: new Date(Number(full.internalDate) || Date.now()).toISOString(), body });
    }
  }));
  return out.slice(0, most);
}
