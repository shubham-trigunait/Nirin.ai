'use client';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { send } from '@/lib/send';

/** Opened by Android's share menu. Saves straight away, unless another website sent the person here, in which case it asks first. */
export function ShareSave({ shared, ask }: { shared: Record<string, string>; ask: boolean }) {
  const [state, setState] = useState<{ at: 'ask' | 'busy' | 'done' | 'failed'; text?: string; id?: number }>({ at: ask ? 'ask' : 'busy' });
  const once = useRef(false);
  const save = async () => { setState({ at: 'busy' }); try { const r = await send('/api/share', shared); setState({ at: 'done', text: r.title, id: r.id }); } catch (e) { setState({ at: 'failed', text: (e as Error).message }); } };
  useEffect(() => { if (!ask && !once.current) { once.current = true; save(); } }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="shared" role="status">
      {state.at === 'ask' && <><h1>Save this to your Library?</h1><p className="wraps">{shared.url || shared.text}</p><button className="solid" onClick={save}>Save</button></>}
      {state.at === 'busy' && <h1>Saving</h1>}
      {state.at === 'done' && <><h1>Saved</h1><p>{state.text}</p><div className="btns"><Link className="solid" href={`/?open=${state.id}&saved=1`}>Open it</Link><Link className="link" href="/library">Go to Library</Link></div></>}
      {state.at === 'failed' && <><h1>Not saved</h1><p>{state.text}</p><Link className="solid" href="/">Open my feed</Link></>}
    </div>
  );
}
