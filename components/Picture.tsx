'use client';
import { useRef, useState } from 'react';
import { send } from '@/lib/send';
import { Face } from './Face';

const SIDE = 320;
/** Crops to a square and shrinks it on the phone, so that the original never leaves it. */
async function shrink(file: File): Promise<string> {
  const img = await createImageBitmap(file), side = Math.min(img.width, img.height), c = document.createElement('canvas');
  c.width = c.height = SIDE;
  const g = c.getContext('2d')!; g.fillStyle = '#fff'; g.fillRect(0, 0, SIDE, SIDE); g.imageSmoothingQuality = 'high';
  g.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, SIDE, SIDE);
  return c.toDataURL('image/jpeg', 0.86).split(',')[1];
}

/** Saved as soon as it is chosen. */
export function Picture({ now }: { now: string }) {
  const [photo, setPhoto] = useState(now), [busy, setBusy] = useState(false), [note, setNote] = useState(''), input = useRef<HTMLInputElement>(null);
  const pick = async (file?: File) => {
    if (!file) return;
    setBusy(true); setNote('');
    try { const data = await shrink(file).catch(() => { throw new Error('That picture could not be opened. Try another one'); }); setPhoto((await send('/api/me/photo', { data })).photo); } catch (e) { setNote((e as Error).message); }
    setBusy(false); if (input.current) input.current.value = '';
  };
  const remove = async () => { setBusy(true); try { await send('/api/me/photo', {}, 'DELETE'); setPhoto(''); } catch (e) { setNote((e as Error).message); } setBusy(false); };
  return (
    <div className="picture">
      <Face photo={photo} size={76} />
      <div>
        <input ref={input} id="picture" type="file" accept="image/*" disabled={busy} onChange={(e) => pick(e.target.files?.[0])} />
        <label htmlFor="picture" className="pill">{busy ? 'Saving' : photo ? 'Change picture' : 'Add a picture'}</label>
        {photo && <button type="button" className="link" disabled={busy} onClick={remove}>Remove</button>}
        {note && <p className="note bad" role="alert">{note}</p>}
      </div>
    </div>
  );
}
