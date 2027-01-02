'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { age, GENDERS, MIN_AGE } from '@/lib/details';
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
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const b = Object.fromEntries(new FormData(e.currentTarget));
    setBusy(true); setNote(''); setYoung(false);
    try { await send('/api/me/details', b); location.href = joined ? '/settings#account' : '/'; }
    catch (x) { setNote((x as Error).message); setYoung(!!b.born && age(String(b.born)) >= 0 && age(String(b.born)) < MIN_AGE); setBusy(false); }
  };
  const remove = async () => { try { await send('/api/me', {}, 'DELETE'); location.href = '/'; } catch (e) { setNote((e as Error).message); } };

  return (
    <>
      <h1>{joined ? 'Your profile' : 'Nice to meet you'}</h1>
      <form className="details" onSubmit={submit}>
        <Picture now={now.photo} />
        <label>Username<span className="at"><i>@</i><input name="username" value={username} onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))} autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={20} required aria-describedby="username-note" /></span></label>
        <p id="username-note" className={said?.problem ? 'tiny bad' : 'tiny'} role="status">{said ? said.problem ?? `@${username} is yours to take` : 'Others see this, and your picture, on things you share.'}</p>
        <label>Name<input name="name" defaultValue={now.name} autoComplete="name" maxLength={80} required /></label>
        {joined && <label>Gender<select name="gender" defaultValue={now.gender}><option value="">Not set</option>{Object.entries(GENDERS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>}
        <label>Date of birth<input name="born" type="date" defaultValue={now.born} autoComplete="bday" min="1907-01-01" required /></label>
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
