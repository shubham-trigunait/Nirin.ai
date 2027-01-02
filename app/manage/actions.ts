'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireAdmin, signIn, signOut } from '@/lib/auth';
import { classify } from '@/lib/classify';
import { q } from '@/lib/db';
import { COLORS } from '@/lib/defaults';
import { store } from '@/lib/admit';
import { collect } from '@/lib/run';
import { fromLink } from '@/lib/sources/link';
import { SOURCE_KINDS, type Topic } from '@/lib/types';

const str = (f: FormData, k: string, max = 500) => String(f.get(k) ?? '').trim().slice(0, max);
const num = (f: FormData, k: string) => { const n = Number(f.get(k)); return Number.isInteger(n) && n > 0 && n < 2 ** 31 ? n : null; };
const say = (msg: string, bad = false): never => { revalidatePath('/'); redirect(`/manage?${new URLSearchParams({ [bad ? 'error' : 'done']: msg })}`); };

export async function login(f: FormData) {
  const how = await signIn(String(f.get('password') ?? '').slice(0, 500));
  redirect(how === 'ok' ? '/manage' : `/manage?no=${how}`);
}
export async function logout() { await signOut(); redirect('/'); }

export async function runNow() { await requireAdmin(); let m = ''; try { m = await collect(); } catch (e) { say(`Collection stopped: ${(e as Error).message}`, true); } say(m); }

export async function addLink(f: FormData) {
  await requireAdmin();
  let message = '', bad = false;
  try {
    const c = await fromLink(str(f, 'url', 2000), str(f, 'title', 200), str(f, 'creator', 120));
    const chosen = num(f, 'topic');
    const topics = await q<Topic>('select * from topics where owner is null order by id');
    const { verdicts: [v] } = await classify([{ ...c, sourceTopicId: chosen }], topics);
    const topicId = chosen ?? v.topicId;
    if (!topicId) throw new Error('No topic matched. Choose one and add it again');
    // You picked this one yourself, so it is published whatever the score.
    const added = await store(c, { ...v, topicId, score: Math.max(v.score, 75), by: 'ai' }, 'published');
    message = added ? `Added “${c.title}”.` : 'That link was already added.';
  } catch (e) { bad = true; message = e instanceof TypeError ? 'That does not look like a full link.' : (e as Error).message; }
  say(message, bad);
}

export async function addSource(f: FormData) {
  await requireAdmin();
  const kind = str(f, 'kind'), value = str(f, 'value', 300);
  if (!Object.hasOwn(SOURCE_KINDS, kind) || !value) say('Choose a kind of source and fill in what to follow.', true);
  const rows = await q('insert into sources (kind, value, topic_id) values ($1,$2,$3) on conflict do nothing returning id', [kind, value, num(f, 'topic')]);
  say(rows.length ? `Added ${value}. It is included from the next collection.` : 'You already follow that.', !rows.length);
}
export async function toggleSource(f: FormData) { await requireAdmin(); await q('update sources set enabled = not enabled where id=$1', [num(f, 'id')]); say('Source updated.'); }
export async function removeSource(f: FormData) { await requireAdmin(); await q('delete from sources where id=$1', [num(f, 'id')]); say('Source removed.'); }

export async function saveTopic(f: FormData) {
  await requireAdmin();
  const id = num(f, 'id'), v = [str(f, 'name', 60), str(f, 'description'), str(f, 'keywords')];
  if (!v[0]) say('Give the topic a name.', true);
  const [clash] = await q('select id from topics where owner is null and lower(name)=lower($1) and id is distinct from $2::int', [v[0], id]);
  if (clash) say('Another topic already has that name.', true);
  if (id) await q('update topics set name=$1, description=$2, keywords=$3 where id=$4 and owner is null', [...v, id]);
  else {
    const [{ n }] = await q('select count(*)::int as n from topics where owner is null');
    await q('insert into topics (name, description, keywords, color) values ($1,$2,$3,$4)', [...v, COLORS[n % COLORS.length]]);
  }
  say(`Saved ${v[0]}.`);
}
export async function removeTopic(f: FormData) {
  await requireAdmin();
  const [{ n }] = await q('select count(*)::int as n from topics where owner is null');
  if (n < 2) say('Keep at least one topic.', true);
  await q('delete from topics where id=$1 and owner is null', [num(f, 'id')]);
  say('Topic removed. Its items no longer appear in the feed.');
}
/** Takes down something a person shared, for good, or keeps it after reports. */
export async function takeDown(f: FormData) { await requireAdmin(); await q(`update shares set state='removed' where item_id=$1`, [num(f, 'id')]); say('Taken down. It cannot be shared again.'); }
export async function keepUp(f: FormData) { await requireAdmin(); await q(`update shares set state='cleared' where item_id=$1 and state in ('on', 'held')`, [num(f, 'id')]); say('Kept. Reports no longer hide it.'); }
export async function clearPicture(f: FormData) {
  await requireAdmin();
  const who = String(f.get('person') ?? '').slice(0, 60);
  await q('delete from photos where user_id=$1', [who]); await q(`update users set photo='' where id=$1`, [who]); say('Picture removed.');
}
export async function hideItem(f: FormData) { await requireAdmin(); await q(`update items set status='hidden' where id=$1`, [num(f, 'id')]); say('Item hidden. It will not be collected again.'); }
