'use client';
import { useRouter } from 'next/navigation';
import { FORMATS, PLATFORMS } from '@/lib/types';
import type { Filters } from '@/lib/feed';

export function Selects({ filters }: { filters: Filters }) {
  const router = useRouter();
  const set = (key: 'format' | 'from', value: string) => {
    const p = new URLSearchParams(filters as Record<string, string>);
    if (value) p.set(key, value); else p.delete(key);
    router.push(p.size ? `/?${p}` : '/');
  };
  return (
    <div className="selects">
      <select aria-label="Type of content" value={filters.format ?? ''} data-on={!!filters.format} onChange={(e) => set('format', e.target.value)}>
        <option value="">All types</option>
        {Object.entries(FORMATS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
      </select>
      <select aria-label="Where it is from" value={filters.from ?? ''} data-on={!!filters.from} onChange={(e) => set('from', e.target.value)}>
        <option value="">All sites</option>
        {Object.entries(PLATFORMS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
      </select>
    </div>
  );
}
