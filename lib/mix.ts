import { q } from './db';
import { picks, type Answers } from './persona';

/** How much of the feed is YouTube Shorts: to begin with, and the least and most it can become. */
const START = 0.4, LEAST = 0.2, MOST = 0.7;
/** Finished posts have been counted since this moment. Anything seen earlier says nothing about what was finished. */
const COUNTED = '2027-01-02T09:45:00Z';

type Tally = { short: boolean; seen: number; good: number };
/**
 * The share of Shorts for one person. Their answer to "How do you like to learn?" sets the start.
 * Then it follows what they do: how often they finish, save or like Shorts, set against everything else. Both begin with twenty imagined posts, so a few swipes change little.
 */
export function share(answers: Answers, tallies: Tally[]): number {
  const style = picks(answers, 'style'), start = style.includes('short') ? 0.5 : style.length && !style.includes('mix') ? 0.25 : START;
  const rate = (short: boolean) => { const t = tallies.find((x) => x.short === short); return (Math.max(0, t?.good ?? 0) + 8) / ((t?.seen ?? 0) + 20); };
  return Math.max(LEAST, Math.min(MOST, start * (rate(true) / rate(false))));
}
export const shareFor = async (visitor: string, answers: Answers) => share(answers, await q<Tally>(
  `select i.platform='youtube' and i.format='short' as short, count(*)::int as seen,
     sum(case when r.vote = -1 then -1 when r.vote = 1 or r.saved or l.item_id is not null then 1 else 0 end)::int as good
   from views v join items i on i.id=v.item_id left join learned l on l.visitor=v.visitor and l.item_id=v.item_id left join reactions r on r.visitor=v.visitor and r.item_id=v.item_id
   where v.visitor=$1 and v.at > greatest(now() - interval '30 days', $2::timestamptz) group by 1`, [visitor, COUNTED]));

type Row = { place: number | string; format: string; platform: string; seen: boolean; vote: number; /** Its place among posts by makers this person has not met, or null. */ novel_line?: number | string | null };
/** In each page, this place goes to a maker the person has not met, from the topics they have seen least. It keeps a feed that learns from closing in on itself. */
const NEW_AT = 6;
/** The first page opens with the best unseen post, whatever it is. After that, Shorts nobody has to see twice are spread evenly through the page. Each list keeps its own order, best first. A topic just added still leads. */
export function mix<T extends Row>(rows: T[], part: number, limit: number, opening = false): T[] {
  const lead = rows.filter((r) => Number(r.place) > 1000), rest = rows.filter((r) => Number(r.place) <= 1000);
  const isShort = (r: T) => r.platform === 'youtube' && r.format === 'short', fit = (r: T) => isShort(r) && !r.seen && r.vote !== -1;
  const shorts = rest.filter(fit), others = rest.filter((r) => !fit(r)), out = lead.slice(0, limit);
  const fresh = rest.filter((r) => r.novel_line != null && !r.seen && r.vote !== -1).sort((a, b) => Number(a.novel_line) - Number(b.novel_line));
  const take = (r: T) => { for (const l of [shorts, others]) { const at = l.indexOf(r); if (at >= 0) l.splice(at, 1); } out.push(r); if (isShort(r)) n++; };
  let n = out.filter(isShort).length;
  if (opening && !out.length && rest[0] && !rest[0].seen) take(rest[0]);
  while (out.length < limit && (shorts.length || others.length)) {
    const other = out.length === NEW_AT ? fresh.find((r) => !out.includes(r)) : undefined;
    if (other) { take(other); continue; }
    const short = shorts.length > 0 && (!others.length || n < part * (out.length + 1));
    take((short ? shorts : others)[0]);
  }
  return out;
}
