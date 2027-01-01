/** Invented items for trying the layout on your own computer. Refuses to touch a real database. */
import { q } from '../lib/db';
import { store } from '../lib/run';
import type { Candidate } from '../lib/types';

async function main() {
  if (process.env.DATABASE_URL) throw new Error('Sample items are only for the local test database. Unset DATABASE_URL first.');
  const topics = await q<{ id: number; name: string }>('select id, name from topics order by id');
  const rows: [Candidate['platform'], Candidate['format'], string, string, string, number, string][] = [
    ['youtube', 'short', 'Sample: one question that fixes a vague feature request', 'Sample Channel', '', 0, 'A single follow-up question to use in your next stakeholder call.'],
    ['web', 'article', 'Sample: why yard density limits quay crane speed', 'Sample Author, Example Port Blog', 'Invented text. When stacks pass a certain height, every move needs extra rehandles, and the crane on the quay ends up waiting for the truck. This sample shows how an article appears in the feed.', 2, 'Explains rehandles and why crane productivity drops in a full yard.'],
    ['youtube', 'video', 'Sample: a full walk through an automated terminal gate', 'Sample Channel Two', '', 2, 'Follows one truck from arrival to exit.'],
    ['web', 'podcast', 'Sample: pricing lessons from a small software company', 'Example Podcast', 'Invented text. Two founders talk through three price changes and what each one did to sign-ups.', 3, 'Three real price changes and their results.'],
    ['web', 'article', 'Sample: writing prompts that hold up in production', 'Example Engineering Blog', 'Invented text. A short guide to testing prompts against real inputs before you ship them.', 1, 'A repeatable way to test prompts before release.'],
    ['web', 'article', 'Sample: how to give an update in ninety seconds', 'Example Careers Site', 'Invented text. Lead with the decision you need, then the risk, then the progress.', 4, 'A three-part structure for short updates.'],
  ];
  for (const [i, [platform, format, title, creator, excerpt, t, reason]] of rows.entries()) {
    await store({ platform, format, title, creator, excerpt, url: `https://example.com/sample-${i}`, creatorUrl: 'https://example.com', thumb: null,
      embedId: platform === 'youtube' ? `samplevid0${i}` : format === 'podcast' ? 'https://example.com/a.mp3' : null, publishedAt: new Date(Date.now() - i * 20 * 3600_000).toISOString() },
      { topicId: topics[t].id, score: 90 - i, reason }, 'published');
  }
  console.log('Added sample items. Delete the .data folder to remove them.');
}
main().then(() => process.exit(0), (e) => { console.error(e.message); process.exit(1); });
