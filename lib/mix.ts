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

type Row = { place: number | string; format: string; platform: string; seen: boolean; vote: number };
/** Shorts nobody has to see twice, spread evenly through the page. Each list keeps its own order, best first. A topic just added still leads. */
export function mix<T extends Row>(rows: T[], part: number, limit: number): T[] {
  const lead = rows.filter((r) => Number(r.place) > 1000), rest = rows.filter((r) => Number(r.place) <= 1000);
  const isShort = (r: T) => r.platform === 'youtube' && r.format === 'short', fit = (r: T) => isShort(r) && !r.seen && r.vote !== -1;
  const shorts = rest.filter(fit), others = rest.filter((r) => !fit(r)), out = lead.slice(0, limit);
  let n = out.filter(isShort).length;
  while (out.length < limit && (shorts.length || others.length)) {
    const short = shorts.length > 0 && (!others.length || n < part * (out.length + 1));
    out.push((short ? shorts : others).shift()!); if (short) n++;
  }
  return out;
}
