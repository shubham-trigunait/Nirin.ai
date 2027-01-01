import Link from 'next/link';
import { cookies } from 'next/headers';
import { Feed } from '@/components/Feed';
import { Selects } from '@/components/Selects';
import { APP_NAME } from '@/lib/brand';
import { q } from '@/lib/db';
import { cleanFilters, getFeed, PAGE, type Filters } from '@/lib/feed';

export const dynamic = 'force-dynamic';

const href = (f: Filters) => { const s = new URLSearchParams(f as Record<string, string>).toString(); return s ? `/?${s}` : '/'; };

export default async function Home({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const filters = cleanFilters(await searchParams);
  const visitor = (await cookies()).get('sift_visitor')?.value ?? '';
  const [topics, items] = await Promise.all([
    q<{ id: number; name: string; color: string }>('select id, name, color from topics order by id'),
    getFeed(filters, visitor),
  ]);
  const { topic: _, ...rest } = filters;
  const key = new URLSearchParams(filters as Record<string, string>).toString();
  const { saved, ...unsaved } = filters;

  return (
    <div className="shell">
      <header className="top">
        <Link href="/" className="brand">{APP_NAME}</Link>
        <nav className="topics" aria-label="Topics">
          <Link href={href(rest)} aria-current={!filters.topic ? 'page' : undefined}>Everything</Link>
          {topics.map((t) => (
            <Link key={t.id} href={href({ ...rest, topic: String(t.id) })} style={{ '--c': t.color } as React.CSSProperties}
              aria-current={filters.topic === String(t.id) ? 'page' : undefined}>{t.name}</Link>
          ))}
          <Link className="aboutm" href="/about">About and privacy</Link>
        </nav>
        <Selects filters={filters} />
        <Link className="savedlink" href={saved ? href(unsaved) : href({ ...filters, saved: '1' })} aria-current={saved ? 'page' : undefined}>Saved</Link>
        <Link className="about" href="/about">About and privacy</Link>
      </header>
      <Feed key={key} initial={items} query={key} page={PAGE} saved={!!saved} filtered={!!key} />
    </div>
  );
}
