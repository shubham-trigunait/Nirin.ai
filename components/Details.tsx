'use client';
import Link from 'next/link';
import { useState } from 'react';
import { age, GENDERS, MIN_AGE } from '@/lib/details';
import { send } from '@/lib/send';

type Now = { name: string; gender: string; born: string; city: string; country: string };
const WHY: Record<number, string> = { 1: 'Location is blocked for this site. Allow it in your browser settings, or carry on without it.', 2: 'Your device could not find its location. Carry on without it, or try again.', 3: 'Finding your location took too long. Try again, or carry on without it.' };

export function Details({ now, joined }: { now: Now; joined: boolean }) {
  const [place, setPlace] = useState(now.city ? `${now.city}, ${now.country}` : ''), [finding, setFinding] = useState(false), [placeNote, setPlaceNote] = useState('');
  const [note, setNote] = useState(''), [busy, setBusy] = useState(false), [young, setYoung] = useState(false);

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
      <h1>{joined ? 'Your details' : 'Nice to meet you'}</h1>
      <form className="details" onSubmit={submit}>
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
        <button className="solid" disabled={busy}>{busy ? 'Saving' : joined ? 'Save changes' : 'Finish'}</button>
        {young && <button type="button" className="link" onClick={remove}>Delete this account and its data</button>}
        {joined ? <Link className="link" href="/settings#account">Cancel</Link> : <p className="tiny">Your date of birth only confirms your age. You can add your city later in Settings. <Link href="/about#privacy">How we use your data</Link></p>}
      </form>
    </>
  );
}
