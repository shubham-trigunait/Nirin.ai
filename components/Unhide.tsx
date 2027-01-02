'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { send } from '@/lib/send';

export function Unhide({ username }: { username: string }) {
  const router = useRouter(), [note, setNote] = useState('');
  return <div className="askrow"><p>You hid everything from @{username}.</p><div className="btns"><button className="solid" onClick={async () => { try { await send('/api/report', { mute: username }, 'DELETE'); router.refresh(); } catch (e) { setNote((e as Error).message); } }}>Show again</button></div>{note && <p className="note bad" role="alert">{note}</p>}</div>;
}
