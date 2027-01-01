'use client';
import { useEffect, useState } from 'react';
import { send } from '@/lib/send';

export function ShareSetup({ address, shortcut, iphone }: { address: string; shortcut: string; iphone: boolean }) {
  const [phone, setPhone] = useState(iphone ? 'iphone' : 'android');
  const [url, setUrl] = useState(address), [note, setNote] = useState('');
  const [install, setInstall] = useState<any>(null);
  useEffect(() => { const on = (e: Event) => { e.preventDefault(); setInstall(e); }; addEventListener('beforeinstallprompt', on); return () => removeEventListener('beforeinstallprompt', on); }, []);
  const copy = async () => { try { await navigator.clipboard.writeText(url); setNote('Copied'); } catch { setNote('Press and hold the address to copy it'); } };
  const reset = async () => { try { const r = await send('/api/share', { reset: true }); setUrl(url.replace(/[^/]+$/, r.key)); setNote('New address made. Update your Shortcut with it.'); } catch (e) { setNote((e as Error).message); } };
  return (
    <>
      <div className="chips" role="group" aria-label="Your phone">{[['android', 'Android'], ['iphone', 'iPhone']].map(([k, v]) => <button key={k} aria-pressed={phone === k} onClick={() => { setPhone(k); setNote(''); }}>{v}</button>)}</div>
      {phone === 'android' ? (
        <ol className="how">
          <li>{install ? <>Add Nirin to your home screen. <button className="pill" onClick={() => install.prompt()}>Add now</button></> : <>In Chrome, open the <strong>⋮</strong> menu and choose <strong>Add to Home screen</strong>, then <strong>Install</strong>.</>}</li>
          <li>In Instagram, LinkedIn or any app, tap <strong>Share</strong>.</li>
          <li>Choose <strong>Nirin</strong>. You may need <strong>More</strong> the first time.</li>
        </ol>
      ) : <>
        {shortcut && <a className="solid" href={shortcut}>Get the Shortcut</a>}
        <div className="addr"><small>Your private address</small><code>{url}</code><button className="pill" onClick={copy}>Copy</button></div>
        <ol className="how">
          {shortcut ? <li>Tap <strong>Get the Shortcut</strong>, and paste your address when it asks.</li> : <>
            <li>Copy the address above. Open Apple’s <strong>Shortcuts</strong> app and tap <strong>+</strong>.</li>
            <li>Name it <strong>Nirin</strong>. Tap the <strong>ⓘ</strong> button and turn on <strong>Show in Share Sheet</strong>.</li>
            <li>Add the action <strong>Get Contents of URL</strong> and paste your address as the URL.</li>
            <li>Open that action’s options. Set <strong>Method</strong> to <strong>POST</strong> and <strong>Request Body</strong> to <strong>JSON</strong>. Add a <strong>Text</strong> field: key <strong>url</strong>, value <strong>Shortcut Input</strong>.</li>
            <li>Add the action <strong>Show Notification</strong> with <strong>Contents of URL</strong> in it. Tap <strong>Done</strong>.</li></>}
          <li>In any app, tap <strong>Share</strong> and choose <strong>Nirin</strong>.</li>
        </ol>
        <p className="tiny">Anyone with this address can add links to your Library, but cannot see anything. <button className="link" onClick={reset}>Make a new one</button></p>
      </>}
      <p className="note" role="status">{note}</p>
    </>
  );
}
