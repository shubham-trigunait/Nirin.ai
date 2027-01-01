'use client';
import Link from 'next/link';
import { useState } from 'react';
import { send } from '@/lib/send';
import { SignIn } from './SignIn';

export function Account({ name, ways, google, email, phone }: { name: string | null; ways: { provider: string; label: string }[]; google: boolean; email: boolean; phone: boolean }) {
  const [note, setNote] = useState('');
  if (name === null) return <><p>Sign in to keep your feed, Library and goals on every device.</p><Link className="solid" href="/signin">Sign in or sign up</Link></>;
  const out = async (everywhere: boolean) => { try { await send('/api/auth/signout', { everywhere }); location.href = '/'; } catch (e) { setNote((e as Error).message); } };
  const has = (p: string) => ways.some((w) => w.provider === p);
  const addGoogle = google && !has('google'), addEmail = email && !has('email') && !has('google');
  return (
    <>
      <p>Signed in{name ? <> as <strong>{name}</strong></> : ''}.</p>
      <ul className="ways">{ways.map((w) => <li key={w.provider + w.label}><small>{{ google: 'Google', email: 'Email', phone: 'Mobile' }[w.provider]}</small>{w.label}</li>)}</ul>
      {(addGoogle || addEmail || (phone && !has('phone'))) && <SignIn adding google={addGoogle} email={addEmail} phone={phone && !has('phone')} />}
      <Link className="pill" href="/welcome">Change my details</Link>
      <div className="btns"><button className="link" onClick={() => out(false)}>Sign out</button><button className="link" onClick={() => out(true)}>Sign out everywhere</button></div>
      {note && <p className="note bad" role="alert">{note}</p>}
    </>
  );
}
