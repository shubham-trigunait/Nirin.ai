'use client';
import { useEffect, useRef, useState } from 'react';
import { Icon } from './Icons';
import { Ring } from './Ring';

type Post = { id: string; name: string; color: string; title: string; line: string; by: string; url: string };
/** Real posts that Nirin has chosen, with its own summaries. Kept here because the live feed opens only after sign-up. The pictures are ours: design/topics.frag. 'color' is each picture's own ground, so the two meet without a line. */
const POSTS: Post[] = [
  { id: 'shipping', name: 'Shipping', color: '#c9ecec', title: 'How to keep freight moving in an outage', line: 'Decide who runs the manual process before you need it.', by: 'The Loadstar', url: 'https://theloadstar.com/how-to-keep-freight-moving-in-an-outage-lessons-from-expeditors' },
  { id: 'product', name: 'Product', color: '#cfe6fa', title: 'AI and the future of the product role', line: 'Aim for outcomes, because execution is where the value is shrinking.', by: 'Silicon Valley Product Group', url: 'https://www.svpg.com/ai-and-the-future-of-the-product-role' },
  { id: 'science', name: 'Science', color: '#dcdcfa', title: 'These asteroids are spinning so fast, they should self-destruct', line: 'Two of them turn once every five minutes or so.', by: 'Quanta Magazine', url: 'https://www.quantamagazine.org/these-asteroids-are-spinning-so-fast-they-should-self-destruct-why-dont-they-20261216' },
  { id: 'finance', name: 'Finance', color: '#fbeac6', title: 'The curious case of FMCG companies making more but earning less', line: 'Sales rose 15 to 20%. Palm oil, sugar and plastic ate the margin.', by: 'Finshots', url: 'https://finshots.in/archive/the-curious-case-of-fmcg-companies-making-more-but-earning-less-2' },
  { id: 'psychology', name: 'Psychology', color: '#f8d8e6', title: '“Dissimilarity pessimism” prevents people from connecting', line: 'Strangers are more willing to talk than you expect.', by: 'PsyPost', url: 'https://www.psypost.org/new-psychology-research-indicates-dissimilarity-pessimism-is-widespread-and-prevents-people-from-connecting' },
  { id: 'software', name: 'Software', color: '#d2eedd', title: 'Building shared coding guidelines for AI (and people too)', line: 'Treat each mistake an agent makes as a gap in the guide.', by: 'Stack Overflow', url: 'https://stackoverflow.blog/2026/12/30/coding-guidelines-for-ai-agents-and-people-too' },
  { id: 'marketing', name: 'Marketing', color: '#fbd9e3', title: 'AI traffic attribution: how to measure what analytics miss', line: 'Ask people on your forms how they heard about you.', by: 'HubSpot', url: 'https://blog.hubspot.com/marketing/ai-traffic-attribution' },
  { id: 'design', name: 'Design', color: '#fcdccc', title: 'UX research cheat sheet', line: 'Usability testing is the best single way to improve what exists.', by: 'Nielsen Norman Group', url: 'https://www.nngroup.com/articles/ux-research-cheat-sheet' },
  { id: 'climate', name: 'Climate', color: '#dcefd0', title: 'EVs, data centres and summer heat lift UK electricity use', line: 'Renewables supplied a record 49% of the power.', by: 'Carbon Brief', url: 'https://www.carbonbrief.org/analysis-evs-data-centres-and-summer-heat-lifts-uk-electricity-use-again-in-2026' },
];
const EVERY = 3200;

/** A phone with the feed in it. It swipes by itself until someone picks a topic. */
export function Preview() {
  const [at, setAt] = useState(0), [auto, setAuto] = useState(true), row = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!auto || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const t = setInterval(() => { if (document.visibilityState === 'visible') setAt((n) => (n + 1) % POSTS.length); }, EVERY);
    return () => clearInterval(t);
  }, [auto]);
  // Keep the topic in view, moving only its own row and never the page.
  useEffect(() => { const r = row.current, b = r?.children[at] as HTMLElement | undefined; if (r && b) r.scrollTo({ left: b.offsetLeft - (r.clientWidth - b.offsetWidth) / 2, behavior: 'smooth' }); }, [at]);
  return (
    <div className="preview">
      <div className="phone">
        <div className="reel" style={{ transform: `translateY(${-100 * at}%)` }}>
          {POSTS.map((p, i) => (
            <article key={p.id} style={{ backgroundColor: p.color }} inert={i !== at} aria-label={p.title}>
              <img src={`/topics/${p.id}.webp`} width={640} height={640} alt="" />
              <div><h3>{p.title}</h3><p>{p.line}</p><a href={p.url} target="_blank" rel="noopener noreferrer"><Icon name="open" />{p.by}</a></div>
            </article>))}
        </div>
        <div className="top" aria-hidden="true"><span><Ring done={at + 1} goal={10} size={34} width={3} /><img src="/nirin.webp" width={26} height={26} alt="" /></span><b>{at + 1} of 10</b></div>
      </div>
      <div className="topicrow" ref={row} role="group" aria-label="See a post on">
        {POSTS.map((p, i) => <button key={p.id} type="button" aria-pressed={i === at} style={{ '--c': p.color } as React.CSSProperties} onClick={() => { setAuto(false); setAt(i); }}><img src={`/topics/${p.id}.webp`} width={64} height={64} alt="" />{p.name}</button>)}
      </div>
    </div>
  );
}
