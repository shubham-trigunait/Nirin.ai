'use client';
import Link from 'next/link';
import { useState } from 'react';
import { send } from '@/lib/send';
import { SignIn } from './SignIn';

export function Account({ name, ways, google, phone }: { name: string | null; ways: { provider: string; label: string }[]; google: boolean; phone: boolean }) {
  const [note, setNote] = useState('');
  if (name === null) return <><p>Sign in to keep your feed, Library and goals on every device.</p><Link className="solid" href="/signin">Sign in or sign up</Link></>;
  const out = async (everywhere: boolean) => { try { await send('/api/auth/signout', { everywhere }); location.href = '/'; } catch (e) { setNote((e as Error).message); } };
  const has = (p: string) => ways.some((w) => w.provider === p);
  return (
    <>
      <p>Signed in{name ? <> as <strong>{name}</strong></> : ''}.</p>
      <ul className="ways">{ways.map((w) => <li key={w.provider + w.label}><small>{w.provider === 'google' ? 'Google' : 'Mobile'}</small>{w.label}</li>)}</ul>
      {((google && !has('google')) || (phone && !has('phone'))) && <SignIn adding google={google && !has('google')} phone={phone && !has('phone')} />}
      <div className="btns"><button className="link" onClick={() => out(false)}>Sign out</button><button className="link" onClick={() => out(true)}>Sign out everywhere</button></div>
      {note && <p className="note bad" role="alert">{note}</p>}
    </>
  );
}
