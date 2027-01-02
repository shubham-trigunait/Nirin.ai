'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { age, GENDERS, MIN_AGE } from '@/lib/details';
import { invent } from '@/lib/names';
import { send } from '@/lib/send';
import { Picture } from './Picture';

type Now = { name: string; gender: string; born: string; city: string; country: string; username: string; photo: string };
const WHY: Record<number, string> = { 1: 'Location is blocked for this site. Allow it in your browser settings, or carry on without it.', 2: 'Your device could not find its location. Carry on without it, or try again.', 3: 'Finding your location took too long. Try again, or carry on without it.' };

export function Details({ now, joined }: { now: Now; joined: boolean }) {
  const [place, setPlace] = useState(now.city ? `${now.city}, ${now.country}` : ''), [finding, setFinding] = useState(false), [placeNote, setPlaceNote] = useState('');
  const [note, setNote] = useState(''), [busy, setBusy] = useState(false), [young, setYoung] = useState(false);

  const [username, setUsername] = useState(now.username), [free, setFree] = useState<{ u: string; problem: string | null } | null>(null);
  useEffect(() => {
    if (!username || username === now.username) return;
    const t = setTimeout(() => { fetch(`/api/me/username?u=${encodeURIComponent(username)}`).then((r) => (r.ok ? r.json() : null)).then((r) => r && setFree({ u: username, problem: r.problem })).catch(() => {}); }, 350);
    return () => clearTimeout(t);
  }, [username, now.username]);
  const said = free && free.u === username && username !== now.username ? free : null;

  // The browser shows its own permission question, and only after this button is pressed.
  const find = () => {
    setPlaceNote('');
    if (!navigator.geolocation) return setPlaceNote(WHY[2]);
    setFinding(true);
    navigator.geolocation.getCurrentPosition(async ({ coords }) => {
      try { const r = await send('/api/me/place', { lat: +coords.latitude.toFixed(2), lon: +coords.longitude.toFixed(2) }); setPlace(`${r.city}, ${r.country}`); }
      catch (e) { setPlaceNote((e as Error).message); }
      setFinding(false);
    }, (e) => { setPlaceNote(WHY[e.code] ?? WHY[2]); setFinding(false); }, { timeout: 15_000, maximumAge: 600_000 });
  };
  const forget = async () => { try { await send('/api/me/place', {}, 'DELETE'); setPlace(''); } catch (e) { setPlaceNote((e as Error).message); } };
  const [pick, setPick] = useState(joined || !now.username); // a new person sees a ready username, and a box only if they want one
  useEffect(() => { if (!pick && said?.problem) setUsername(invent()); }, [pick, said?.problem]); // someone has that one: move on to another
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const b = Object.fromEntries(new FormData(e.currentTarget));
    setBusy(true); setNote(''); setYoung(false);
    try { await send('/api/me/details', b); location.href = joined ? '/settings#account' : '/'; }
    catch (x) { setNote((x as Error).message); if (/username/i.test((x as Error).message)) setPick(true); setYoung(!!b.born && age(String(b.born)) >= 0 && age(String(b.born)) < MIN_AGE); setBusy(false); }
  };
  const remove = async () => { try { await send('/api/me', {}, 'DELETE'); location.href = '/'; } catch (e) { setNote((e as Error).message); } };

  return (
    <>
      <h1>{joined ? 'Your profile' : now.name ? `Hi ${now.name.split(' ')[0]}` : 'Nice to meet you'}</h1>
      {!joined && <p>One quick thing before your feed.</p>}
      <form className="details" onSubmit={submit}>
        {joined && <Picture now={now.photo} />}
        {!pick && <div className="given"><input type="hidden" name="username" value={username} /><p>You are <strong aria-live="polite">@{username}</strong></p><div><button type="button" className="pill" onClick={() => { setNote(''); setUsername(invent()); }}>Try another</button><button type="button" className="pill" onClick={() => setPick(true)}>Choose my own</button></div></div>}
        {pick && <><label>Username<span className="at"><i>@</i><input name="username" value={username} onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))} autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={20} required autoFocus={!joined && !!now.username} aria-describedby="username-note" /></span></label>
        <p id="username-note" className={said?.problem ? 'tiny bad' : 'tiny'} role="status">{said ? said.problem ?? `@${username} is yours to take` : 'Others see this, and your picture, on things you share.'}</p></>}
        {joined || !now.name ? <label>Name<input name="name" defaultValue={now.name} autoComplete="name" maxLength={80} required /></label> : <input type="hidden" name="name" value={now.name} />}
        {joined && <label>Gender<select name="gender" defaultValue={now.gender}><option value="">Not set</option>{Object.entries(GENDERS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>}
        <label>Date of birth<Born now={now.born} /></label>
        {joined && <div className="place">
          <strong>Location <small>optional</small></strong>
          {place ? <p><span>{place}</span><button type="button" className="link" onClick={forget}>Remove</button></p>
            : <button type="button" className="pill" onClick={find} disabled={finding}>{finding ? 'Finding your city' : 'Use my location'}</button>}
          {placeNote && <p className="note bad" role="alert">{placeNote}</p>}
          <p className="tiny">I keep only your city, to show more about where you live.</p>
        </div>}
        {note && <p className="note bad" role="alert">{note}</p>}
        <button className="solid" disabled={busy || !!said?.problem}>{busy ? 'Saving' : joined ? 'Save changes' : 'Next'}</button>
        {young && <button type="button" className="link" onClick={remove}>Delete this account and its data</button>}
        {joined ? <Link className="link" href="/settings#account">Cancel</Link> : <p className="tiny">Only your username and picture are ever shown to others. Your date of birth confirms your age. <Link href="/about#privacy">How we use your data</Link></p>}
      </form>
    </>
  );
}

/** Typed on the number pad, day first. The phone's own date wheel starts at today, decades away from most birthdays. */
function Born({ now }: { now: string }) {
  const [text, setText] = useState(now ? now.split('-').reverse().join(' / ') : '');
  const d = text.replace(/\D/g, ''), iso = d.length === 8 ? `${d.slice(4)}-${d.slice(2, 4)}-${d.slice(0, 2)}` : '';
  const type = (v: string) => {
    const gone = v.length < text.length; let n = v.replace(/\D/g, '');
    const parts = v.split(/\D+/).filter(Boolean); // 5/3/1994, pasted or filled in by the browser
    if (parts.length === 3 && parts[0].length === 4) n = parts[2].padStart(2, '0') + parts[1].padStart(2, '0') + parts[0]; else if (parts.length === 3 && parts[2].length === 4) n = parts[0].padStart(2, '0') + parts[1].padStart(2, '0') + parts[2];
    n = n.slice(0, 8); const out = [n.slice(0, 2), n.slice(2, 4), n.slice(4)].filter(Boolean).join(' / ');
    setText(!gone && (n.length === 2 || n.length === 4) ? `${out} / ` : out);
  };
  return <><input value={text} onChange={(e) => type(e.target.value)} inputMode="numeric" autoComplete="bday" placeholder="DD / MM / YYYY" maxLength={14} required pattern="\d{2} / \d{2} / \d{4}" title="Day, month and year, such as 05 / 03 / 1994" /><input type="hidden" name="born" value={iso} /></>;
}
