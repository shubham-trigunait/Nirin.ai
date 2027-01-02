import type { Metadata } from 'next';
import { headers } from 'next/headers';
import Link from 'next/link';
import { Submit } from '@/components/Submit';
import { isAdmin, passwordReady } from '@/lib/auth';
import { APP_NAME } from '@/lib/brand';
import { q } from '@/lib/db';
import { FORMATS, PLATFORMS, SOURCE_KINDS, type Format, type Platform, type Source, type Topic } from '@/lib/types';
import * as act from './actions';

export const metadata: Metadata = { title: 'Manage', robots: { index: false } };
export const dynamic = 'force-dynamic';
export const maxDuration = 300;

const KEYS = [
  ['ANTHROPIC_API_KEY', 'AI summaries and quality check', 'articles show only their opening lines and weak items get through'],
  ['YOUTUBE_API_KEY', 'YouTube', 'YouTube sources are skipped'],
  ['INSTAGRAM_TOKEN', 'Instagram creators', 'add reels by link below'],
  ['X_BEARER_TOKEN', 'X (paid per post read)', 'add posts by link below'],
  ['GOOGLE_CLIENT_ID', 'Google sign-in and YouTube', 'people cannot sign in with Google'],
  ['TWILIO_VERIFY_SID', 'Sign-in by mobile number (paid per code)', 'only Google sign-in is offered'],
  ['GOOGLE_CLIENT_SECRET', 'Google secret', 'Google sign-in and YouTube are off'],
] as const;

export default async function Manage({ searchParams }: { searchParams: Promise<{ done?: string; error?: string; no?: string }> }) {
  const { done, error, no } = await searchParams;
  const notice = (done || error) && <p className={error ? 'notice bad' : 'notice'} role="status">{String(error || done).slice(0, 500)}</p>;
  if (!(await isAdmin())) {
    return (
      <main className="page narrow">
        <h1>Manage {APP_NAME}</h1>
        {/* Nothing from the address is shown here, so a link cannot put words on this page. */}
        {no && <p className="notice bad" role="status">{no === 'wait' ? 'Too many tries. Wait 15 minutes.' : 'That password is not right.'}</p>}
        {passwordReady() ? (
          <form action={act.login} className="stack">
            <label>Password<input type="password" name="password" autoComplete="current-password" required /></label>
            <Submit>Sign in</Submit>
          </form>
        ) : <p>Set <code>ADMIN_PASSWORD</code> to at least 12 characters in your hosting settings, then redeploy to use this page.</p>}
        <p><Link href="/">Back to the feed</Link></p>
      </main>
    );
  }
  const [topics, sources, items, posts, [run]] = await Promise.all([
    q<Topic>('select * from topics where owner is null order by id'),
    q<Source>('select * from sources order by topic_id nulls last, kind, id'),
    q<{ id: number; title: string; url: string; creator: string; platform: Platform; format: Format; score: number; topic: string }>(
      `select i.id, i.title, i.url, i.creator, i.platform, i.format, i.score, t.name as topic from items i join topics t on t.id=i.topic_id where status='published' order by i.created_at desc, i.id desc limit 40`),
    q<{ id: number; title: string; url: string; state: string; username: string; person: string; photo: string; topic: string; reports: number }>(
      `select i.id, i.title, i.url, s.state, u.username, u.id as person, u.photo, coalesce(t.name, 'All of Nirin') as topic, (select count(*)::int from reports r where r.item_id=i.id) as reports from shares s join items i on i.id=s.item_id join users u on u.id=s.visitor left join topics t on t.id=s.topic_id
       order by (s.state='held') desc, s.created_at desc limit 60`),
    q<{ summary: string; started_at: Date; finished_at: Date | null }>('select * from runs order by id desc limit 1'),
  ]);
  const h = await headers();
  const redirect = `${process.env.SITE_URL?.replace(/\/$/, '') || `https://${h.get('host')}`}/api/connect/youtube/callback`;
  const pick = (name = 'topic', blank = 'Choose automatically') => (
    <select name={name} aria-label="Topic"><option value="">{blank}</option>{topics.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
  );
  return (
    <main className="page">
      <div className="headrow"><h1>Manage {APP_NAME}</h1><Link href="/">Open the feed</Link><form action={act.logout}><button>Sign out</button></form></div>
      {notice}

      <section>
        <h2>Collection</h2>
        <p>Runs by itself three times a day, and empty topics fill on their own. You do not need the button. {run ? `Last run ${new Date(run.started_at).toUTCString()}: ${run.summary}` : 'It has not run yet.'}</p>
        <form action={act.runNow}><Submit busy="Collecting, this can take a few minutes">Collect now</Submit></form>
        <ul className="keys">{KEYS.map(([k, what, without]) => <li key={k} data-ok={!!process.env[k]}><strong>{what}</strong> {process.env[k] ? 'is connected' : <>is not connected, so {without}. Add <code>{k}</code></>}</li>)}</ul>
      </section>

      <section>
        <h2>Shared by people</h2>
        <p>Anything reported by three people is hidden until you decide. Look at the ones marked Hidden first.</p>
        <ul className="rows">{posts.map((p) => (
          <li key={`${p.id} ${p.person}`}><div><a href={p.url} target="_blank" rel="noopener">{p.title}</a><span>@{p.username}, {p.topic}</span>
            <span className={p.reports ? 'bad' : ''}>{{ on: 'Showing', held: 'Hidden after reports', cleared: 'Kept by you', removed: 'Taken down' }[p.state]}{p.reports ? `, ${p.reports} reports` : ''}</span></div>
            <form><input type="hidden" name="id" value={p.id} /><input type="hidden" name="person" value={p.person} />{p.state !== 'removed' && <button formAction={act.takeDown}>Take down</button>}{p.state !== 'cleared' && p.state !== 'removed' && p.reports > 0 && <button formAction={act.keepUp}>Keep</button>}{p.photo && <button formAction={act.clearPicture}>Remove picture</button>}</form></li>))}
          {!posts.length && <li>Nobody has shared anything yet.</li>}</ul>
      </section>

      <section>
        <h2>YouTube sign-in</h2>
        <p>In Google Cloud, the web client needs this authorised redirect address: <code>{redirect}</code></p>
      </section>

      <section>
        <h2>Add a link</h2>
        <p>For LinkedIn posts, and anything else you come across. Title and owner are filled in for you on YouTube, X and most websites. Instagram and LinkedIn need both.</p>
        <form action={act.addLink} className="grid">
          <label className="full">Link<input name="url" type="url" required placeholder="https://" /></label>
          <label>Title<input name="title" maxLength={200} /></label>
          <label>Content owner<input name="creator" maxLength={120} /></label>
          <label>Topic{pick()}</label>
          <Submit busy="Adding">Add link</Submit>
        </form>
      </section>

      <section>
        <h2>Sources</h2>
        <form action={act.addSource} className="grid">
          <label>Kind<select name="kind">{Object.entries(SOURCE_KINDS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select></label>
          <label>What to follow<input name="value" required placeholder="Search words, @handle or website" /></label>
          <label>Topic{pick()}</label>
          <Submit busy="Adding">Add source</Submit>
        </form>
        <ul className="rows">{sources.map((s) => (
          <li key={s.id} data-off={!s.enabled}>
            <div><strong>{s.value}</strong><span>{SOURCE_KINDS[s.kind]?.label}{s.topic_id ? ` for ${topics.find((t) => t.id === s.topic_id)?.name}` : ''}</span>
              <span className={s.last_status?.startsWith('Failed') ? 'bad' : ''}>{s.enabled ? s.last_status ?? 'Not run yet' : 'Paused'}</span></div>
            <form><input type="hidden" name="id" value={s.id} /><button formAction={act.toggleSource}>{s.enabled ? 'Pause' : 'Resume'}</button><button formAction={act.removeSource}>Remove</button></form>
          </li>))}</ul>
      </section>

      <section>
        <h2>Topics</h2>
        <p>The description tells the AI what counts as useful. Keywords are the backup when the AI is not connected.</p>
        {[...topics, null].map((t) => (
          <details key={t?.id ?? 'new'} className="topic" style={{ '--c': t?.color ?? '#fff' } as React.CSSProperties}>
            <summary>{t?.name ?? 'Add a topic'}</summary>
            <form action={act.saveTopic} className="stack">
              {t && <input type="hidden" name="id" value={t.id} />}
              <label>Name<input name="name" defaultValue={t?.name} required maxLength={60} /></label>
              <label>What belongs here<textarea name="description" defaultValue={t?.description} rows={3} maxLength={500} /></label>
              <label>Keywords, separated by commas<textarea name="keywords" defaultValue={t?.keywords} rows={2} maxLength={500} /></label>
              <div className="btns"><Submit busy="Saving">Save topic</Submit>{t && <button formAction={act.removeTopic}>Remove topic</button>}</div>
            </form>
          </details>))}
      </section>

      <section>
        <h2>Latest items</h2>
        <ul className="rows">{items.map((i) => (
          <li key={i.id}><div><a href={i.url} target="_blank" rel="noopener">{i.title}</a><span>{i.creator}</span><span>{FORMATS[i.format]}, {PLATFORMS[i.platform]}, {i.topic}, score {i.score}</span></div>
            <form action={act.hideItem}><input type="hidden" name="id" value={i.id} /><button>Hide</button></form></li>))}
          {!items.length && <li>Nothing collected yet. Press Collect now above.</li>}</ul>
      </section>
    </main>
  );
}
