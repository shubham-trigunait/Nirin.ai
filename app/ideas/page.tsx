import type { Metadata } from 'next';
import { NextQuestion } from '@/components/NextQuestion';
import { Rows } from '@/components/Rows';
import { Shell } from '@/components/Shell';
import { APP_NAME, TAGLINE } from '@/lib/brand';
import { getFeed } from '@/lib/feed';
import { me } from '@/lib/me';
import { aims, option, TAGS, unanswered, type Tag } from '@/lib/persona';

export const metadata: Metadata = { title: 'Ideas' };
export const dynamic = 'force-dynamic';

export default async function Ideas() {
  const { visitor, profile } = await me();
  const industry = profile.answers.industry as Tag | undefined;
  const any = { ...profile, topics: [] }; // industry news is worth showing even outside the chosen topics
  const [news, skill] = await Promise.all([
    industry ? getFeed({ visitor, profile: any, tags: [industry], limit: 5 }) : [],
    profile.answers.skill && profile.answers.skill !== 'time' ? getFeed({ visitor, profile: any, tags: [profile.answers.skill], limit: 3 }) : [],
  ]);
  const could = aims(profile.answers), [next] = unanswered(profile.answers);
  return (
    <Shell at="/ideas" name={APP_NAME} tagline={TAGLINE}>
      <main className="page">
        <h1>Ideas for you</h1>
        {could && <section><h2>You could</h2><ul className="could">{could.map((c) => <li key={c}>{c}</li>)}</ul><p className="tiny">Based on your work: {option('role', profile.answers.role)?.label.toLowerCase()}.</p></section>}
        {industry && <section><h2>Where {(industry === 'software' ? 'software and IT' : TAGS[industry].toLowerCase())} is heading</h2>{news.length ? <Rows items={news} /> : <p>No recent items on this yet. New ones arrive daily.</p>}</section>}
        {skill.length > 0 && <section><h2>To build your skill</h2><Rows items={skill} /></section>}
        {next && <section><h2>{could || industry ? 'Help me get closer' : 'Start with one question'}</h2><NextQuestion q={next} /></section>}
      </main>
    </Shell>
  );
}
