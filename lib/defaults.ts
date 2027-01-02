import type { SourceKind } from './types';

/** Starting point only. Everything here can be edited on /manage after the first run. */
export const COLORS = ['#F7B9CD', '#C9B3F2', '#F5D9A6', '#EBA9D0', '#B3A4EC', '#F6C3A9', '#DDBFEA', '#EFD0B8'];

export const DEFAULT_TOPICS: { name: string; description: string; keywords: string; sources: [SourceKind, string][] }[] = [
  {
    name: 'Product management',
    description: 'Practical product craft: discovery, prioritisation, specs, metrics, stakeholder work. Not motivational content or course promotion.',
    keywords: 'product manager, product management, prd, roadmap, user research, product discovery, product strategy, prioritisation, prioritization',
    sources: [['yt_shorts', 'product management tips'], ['yt_videos', 'product management case study'],
      ['feed', 'https://www.lennysnewsletter.com/feed'], ['feed', 'https://www.svpg.com/feed/']],
  },
  {
    name: 'AI and technology',
    description: 'How AI tools, models and software work and how to use them well. Prefer demonstrations and evidence over hype.',
    keywords: 'ai, llm, machine learning, claude, gpt, agents, software, automation, developer',
    sources: [['yt_shorts', 'ai tools explained'], ['hn_search', 'ai agents'], ['feed', 'https://simonwillison.net/atom/everything/']],
  },
  {
    name: 'Ports and shipping',
    description: 'Container terminals, port operations, shipping lines, logistics technology and maritime trade.',
    keywords: 'port, ports, terminal, container, shipping, vessel, maritime, logistics, freight, cargo, supply chain',
    sources: [['yt_shorts', 'container port operations'], ['yt_videos', 'container terminal automation'],
      ['feed', 'https://gcaptain.com/feed/'], ['feed', 'https://theloadstar.com/feed/'], ['feed', 'https://splash247.com/feed/']],
  },
  {
    name: 'Business and startups',
    description: 'How companies are built and run: strategy, business models, go-to-market, real company breakdowns.',
    keywords: 'startup, founder, business model, strategy, revenue, pricing, growth, company, market',
    sources: [['yt_shorts', 'business case study explained'], ['hn_search', 'startup'],
      ['feed', 'https://inc42.com/feed/'], ['feed', 'https://www.notboring.co/feed'], ['feed', 'https://fs.blog/feed/'], ['feed', 'https://www.ycombinator.com/blog/rss/']],
  },
  {
    name: 'Career growth',
    description: 'Specific, usable advice on interviews, communication, leadership and productivity at work.',
    keywords: 'career, interview, leadership, productivity, communication, resume, manager, skills',
    sources: [['yt_shorts', 'career communication skills'], ['yt_shorts', 'product manager interview']],
  },
];
