'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { send } from '@/lib/send';

type Props = { ready: boolean; state: 'none' | 'updating' | 'working' | 'problem' | 'lapsed'; name: string; channels: number; found: number; when: string };

export function YouTube({ ready, state, name, channels, found, when }: Props) {
  const router = useRouter();
  const [note, setNote] = useState('');
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  // While videos are being found, look again every few seconds.
  useEffect(() => { if (state !== 'updating') return; const t = setInterval(() => router.refresh(), 5000); return () => clearInterval(t); }, [state, router]);
  const act = async (method: 'POST' | 'DELETE') => {
    setBusy(true); setNote('');
    try { await send('/api/connect/youtube', {}, method); setSure(false); router.refresh(); } catch (e) { setNote((e as Error).message); } finally { setBusy(false); }
  };
  if (state === 'none') return (
    <div className="tile">
      <h2>YouTube</h2>
      <p>Connect your account and your feed will include:</p>
      <ul><li>New videos and Shorts from channels you follow</li><li>More from the channels whose videos you like</li><li>Videos found for your topics and your answers</li></ul>
      {ready ? <a className="solid" href="/api/connect/youtube">Connect YouTube</a> : <p className="notice">Almost ready. The site owner still has to finish the Google setup.</p>}
      <p className="tiny">View only. Nothing is ever posted, liked or changed on your account. <a href="/about#youtube">What we read and why</a></p>
    </div>
  );
  return (
    <div className="tile" data-on>
      <h2>YouTube</h2>
      {state === 'lapsed' ? <><p>Google has ended this connection. This happens from time to time. Connect again to keep new videos coming.</p><a className="solid" href="/api/connect/youtube">Connect again</a></>
        : state === 'updating' ? <p role="status"><span className="pulse" />Finding videos for you. This takes about a minute, and you can keep using the app.</p>
        : <>
          <p>Connected as <strong>{name || 'your account'}</strong>.</p>
          <p>{state === 'problem' ? 'The last update did not finish. Try it again.' : `Using ${channels} ${channels === 1 ? 'channel' : 'channels'}. The last update ${when} found ${found} new ${found === 1 ? 'video' : 'videos'} that fit your topics.`}</p>
          <button className="solid" disabled={busy} onClick={() => act('POST')}>Update now</button>
        </>}
      <p className="note" role="status">{note}</p>
      {sure ? <div className="btns"><button className="solid bad" disabled={busy} onClick={() => act('DELETE')}>Disconnect</button><button className="link" onClick={() => setSure(false)}>Keep connected</button></div>
        : <button className="link" onClick={() => setSure(true)}>Disconnect YouTube</button>}
    </div>
  );
}
