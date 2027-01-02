'use client';
import { useState } from 'react';
import { DAYS } from './days';
import { Icon } from './Icons';

type Post = { name: string; color: string; title: string; by: string; url: string; lines: string[] };
/** Real posts that Nirin has chosen, with its own summaries. Kept here because the live feed opens only after sign-up. */
const WORK: Post[] = [
  { name: 'Product', color: '#3f9fe6', title: 'AI and the future of the product role', by: 'Marty Cagan, Silicon Valley Product Group', url: 'https://www.svpg.com/ai-and-the-future-of-the-product-role',
    lines: ['AI is automating much of the work of coordinating delivery.', 'Demand stays high for people who can work out what is worth building.', 'Aim for outcomes, because execution is where the value is shrinking.'] },
  { name: 'Marketing', color: '#d9628f', title: 'AI traffic attribution: how to measure what analytics miss', by: 'Jenica Romanchuk, HubSpot', url: 'https://blog.hubspot.com/marketing/ai-traffic-attribution',
    lines: ['Only 0.5% of 28.9 million visits could be traced to an AI tool.', 'Those visitors became strong leads at about three times the search rate.', 'Ask people on your forms how they heard about you.'] },
  { name: 'Finance', color: '#c98a2b', title: 'The curious case of FMCG companies making more but earning less', by: 'Finshots', url: 'https://finshots.in/archive/the-curious-case-of-fmcg-companies-making-more-but-earning-less-2',
    lines: ['Indian FMCG firms grew revenue 15 to 20%, but profits lagged.', 'Palm oil, sugar and plastic packaging cost more and ate the margin.', 'Firms held back price rises to protect sales volumes.'] },
  { name: 'Shipping', color: '#149a96', title: 'How to keep freight moving in an outage', by: 'Alex Lennane, The Loadstar', url: 'https://theloadstar.com/how-to-keep-freight-moving-in-an-outage-lessons-from-expeditors',
    lines: ['A 2022 cyberattack left Expeditors moving freight by hand for weeks.', 'Sorting out the records afterwards was harder than the attack.', 'Decide who runs the manual process before you need it.'] },
  { name: 'Design', color: '#e0794f', title: 'UX research cheat sheet', by: 'Susan Farrell and Maria Rosala, NN/g', url: 'https://www.nngroup.com/articles/ux-research-cheat-sheet',
    lines: ['Research helps most before the team commits to a solution.', 'Usability testing is the best single way to improve what exists.', 'You do not need every method. Mix a few and vary them.'] },
  { name: 'Software', color: '#4d9a78', title: 'Building shared coding guidelines for AI (and people too)', by: 'Ryan Donovan, Stack Overflow', url: 'https://stackoverflow.blog/2026/12/30/coding-guidelines-for-ai-agents-and-people-too',
    lines: ['Coding agents cannot pick up habits your team never wrote down.', 'Spell out naming, errors and logging, with clear examples.', 'Treat each mistake an agent makes as a gap in the guide.'] },
];
const CURIOUS: Post[] = [
  { name: 'Psychology', color: '#e59ab8', title: '“Dissimilarity pessimism” prevents people from connecting', by: 'Eric W. Dolan, PsyPost', url: 'https://www.psypost.org/new-psychology-research-indicates-dissimilarity-pessimism-is-widespread-and-prevents-people-from-connecting',
    lines: ['We skip talking to people unlike us, assuming they are not interested.', 'Six experiments with 3,800 people found that guess is usually wrong.', 'Strangers are more willing to talk than you expect.'] },
  { name: 'Science', color: '#7c7fe0', title: 'These asteroids are spinning so fast, they should self-destruct', by: 'Robin George Andrews, Quanta Magazine', url: 'https://www.quantamagazine.org/these-asteroids-are-spinning-so-fast-they-should-self-destruct-why-dont-they-20261216',
    lines: ['Astronomers found 66 asteroids spinning past the supposed limit.', 'Two of them, each about 2 km wide, turn once every five minutes or so.', 'Solid or rubble? The answer changes how we would deflect one.'] },
  { name: 'Climate', color: '#7fb069', title: 'EVs, data centres and summer heat lift UK electricity use', by: 'Carbon Brief', url: 'https://www.carbonbrief.org/analysis-evs-data-centres-and-summer-heat-lifts-uk-electricity-use-again-in-2026',
    lines: ['UK electricity demand rose about 1.5% in 2026, its third rise in a row.', 'Electric cars caused roughly half of the increase.', 'Renewables supplied a record 49% of the power.'] },
];
const ALL = [...WORK, ...CURIOUS];


/** The same 42 days, coloured by what someone picks, and a post they would get for it. */
export function Swap() {
  const [on, setOn] = useState(['Product', 'Psychology']), [show, setShow] = useState('Product');
  const post = ALL.find((p) => p.name === show)!, colors = ALL.filter((p) => on.includes(p.name)).map((p) => p.color);
  const pick = (name: string) => {
    if (!on.includes(name)) { setOn([...on, name]); setShow(name); return; }
    if (on.length === 1) return; // there is always something to show
    const left = on.filter((n) => n !== name); setOn(left); if (show === name) setShow(left.at(-1)!);
  };
  const pills = (list: Post[]) => list.map((p) => <button key={p.name} type="button" aria-pressed={on.includes(p.name)} style={{ '--c': p.color } as React.CSSProperties} onClick={() => pick(p.name)}><i />{p.name}</button>);
  return (
    <div className="swap">
      <div className="picks">
        <h3 id="work">I work in</h3><div role="group" aria-labelledby="work">{pills(WORK)}</div>
        <h3 id="curious">I am curious about</h3><div role="group" aria-labelledby="curious">{pills(CURIOUS)}</div>
        <div className="days" aria-hidden="true">{Array.from({ length: DAYS }, (_, i) => <i key={i} style={{ backgroundColor: colors[(i * 5 + Math.floor(i / 21)) % colors.length], transitionDelay: `${i * 9}ms` }} />)}</div>
        <p className="tiny">Your {DAYS} days, filled with {on.length === 1 ? on[0].toLowerCase() : `${on.slice(0, -1).join(', ').toLowerCase()} and ${on.at(-1)!.toLowerCase()}`}.</p>
      </div>
      <article className="sample glass" aria-live="polite" style={{ '--c': post.color } as React.CSSProperties}>
        <h3>{post.title}</h3>
        <ul>{post.lines.map((l) => <li key={l}>{l}</li>)}</ul>
        <p>{post.by}</p>
        <a href={post.url} target="_blank" rel="noopener noreferrer"><Icon name="open" />Read the original</a>
      </article>
    </div>
  );
}
