/**
 * What Nirin asks, and what each answer does to the feed.
 * Every question is answered by tapping an option. Weights raise items carrying that tag (see TAGS).
 * Keep questions about work and learning. Do not add questions on health, religion, politics, money owed or family.
 */
export const TAGS = {
  shipping: 'Shipping and logistics', software: 'Software and IT', finance: 'Finance', health: 'Healthcare', education: 'Education',
  retail: 'Retail and e-commerce', manufacturing: 'Manufacturing', energy: 'Energy', media: 'Media and marketing', government: 'Public sector',
  ai: 'AI', product: 'Product', engineering: 'Engineering', data: 'Data', design: 'Design', sales: 'Sales and marketing', operations: 'Operations',
  leadership: 'Leadership', communication: 'Communication', strategy: 'Strategy', startups: 'Startups', interviews: 'Interviews', productivity: 'Productivity',
  basics: 'For beginners', advanced: 'In depth',
} as const;
export type Tag = keyof typeof TAGS;

/** Used when the AI is not connected. */
export const TAG_WORDS: Partial<Record<Tag, string>> = {
  shipping: 'port|ports|terminal|container|containers|shipping|vessel|vessels|maritime|freight|cargo|logistics|supply chain|tanker|tankers|carrier|carriers',
  software: 'software|developer|developers|code|coding|api|sql|open source|cloud|app|apps', finance: 'bank|banks|banking|fintech|investor|investors|stocks|earnings|funding',
  health: 'hospital|hospitals|healthcare|medical|pharma|biotech', education: 'school|schools|student|students|university|teaching|education',
  retail: 'retail|e-commerce|ecommerce|parcel|shopify|consumer', manufacturing: 'factory|factories|manufacturing|supplier|suppliers|automotive',
  energy: 'oil|gas|lng|energy|solar|battery|batteries|nuclear', media: 'advertising|creator|creators|media|brand|brands|marketing', government: 'regulation|regulations|government|policy|sanctions|tariff|tariffs',
  ai: 'ai|llm|llms|gpt|claude|agents|agent|machine learning|openai|anthropic|gemini', product: 'product manager|product management|roadmap|prd|user research|product discovery',
  engineering: 'engineer|engineers|engineering|architecture|debugging|database', data: 'data|analytics|metrics|dashboard|dataset', design: 'design|designer|ux|ui|prototype',
  sales: 'sales|marketing|customers|go-to-market|pricing', operations: 'operations|process|efficiency|automation|workflow', leadership: 'leader|leaders|leadership|ceo|manager|managers|team|teams',
  communication: 'communication|writing|presentation|feedback|storytelling', strategy: 'strategy|strategic|competitive|market share', startups: 'startup|startups|founder|founders|venture',
  interviews: 'interview|interviews|hiring|resume|career', productivity: 'productivity|habits|focus|time management', basics: 'beginner|beginners|introduction|explained|basics', advanced: 'deep dive|in depth|advanced',
};
/** Weight keys are a Tag, or "f:<format>" for a preferred type of content. */
export type Weights = Partial<Record<Tag | 'f:short' | 'f:video' | 'f:article' | 'f:podcast', number>>;
export type Option = { id: string; label: string; w: Weights };
/** 'one' marks questions where several answers would contradict each other. */
export type Question = { id: string; ask: string; options: Option[]; one?: boolean };
const o = (id: string, label: string, w: Weights = {}): Option => ({ id, label, w });

export const QUESTIONS: Question[] = [
  { id: 'industry', ask: 'Which industry do you work in, or want to?', options: [
    o('shipping', 'Ports, shipping and logistics', { shipping: 16 }), o('software', 'Software and IT', { software: 16 }), o('finance', 'Banking and finance', { finance: 16 }),
    o('retail', 'Retail and e-commerce', { retail: 16 }), o('manufacturing', 'Manufacturing', { manufacturing: 16 }), o('health', 'Healthcare', { health: 16 }),
    o('education', 'Education', { education: 16 }), o('media', 'Media and marketing', { media: 16 }), o('energy', 'Energy', { energy: 16 }), o('government', 'Public sector', { government: 16 })] },
  { id: 'role', ask: 'What is your work mostly about?', options: [
    o('product', 'Building products', { product: 12, design: 3 }), o('engineering', 'Engineering or IT', { engineering: 12, software: 4 }), o('operations', 'Running operations', { operations: 12 }),
    o('sales', 'Sales or marketing', { sales: 12 }), o('data', 'Data and analysis', { data: 12 }), o('design', 'Design', { design: 12 }), o('people', 'Managing people', { leadership: 12 }), o('student', 'Studying', { basics: 8, interviews: 6 })] },
  { id: 'goal', ask: 'What do you want most right now?', options: [
    o('promotion', 'Get promoted', { leadership: 9, communication: 7 }), o('switch', 'Change jobs or careers', { interviews: 12 }), o('ai', 'Get good at using AI', { ai: 12 }),
    o('business', 'Start something of my own', { startups: 12, strategy: 5 }), o('expert', 'Become an expert in my field', { advanced: 8, strategy: 5 }), o('lead', 'Lead a team well', { leadership: 12 })] },
  { id: 'workplace', ask: 'Where do you work right now?', options: [
    o('large', 'A large company', { strategy: 5, leadership: 3 }), o('mid', 'A mid-sized company', { operations: 4, strategy: 3 }), o('startup', 'A startup', { startups: 8 }),
    o('own', 'My own business', { startups: 7, sales: 5 }), o('public', 'Government or non-profit', { government: 7 }), o('none', 'Not working right now', { interviews: 7 })] },
  { id: 'style', ask: 'How do you like to learn?', options: [
    o('short', 'Short videos', { 'f:short': 14 }), o('long', 'Longer videos', { 'f:video': 14 }), o('read', 'Quick reads', { 'f:article': 10 }), o('listen', 'Listening', { 'f:podcast': 14 }), o('mix', 'A mix of everything')] },
  { id: 'skill', ask: 'Which skill would help you most right now?', options: [
    o('communication', 'Communicating clearly', { communication: 12 }), o('strategy', 'Thinking strategically', { strategy: 12 }), o('data', 'Working with data', { data: 12 }),
    o('ai', 'Using AI tools', { ai: 12 }), o('leadership', 'Leading people', { leadership: 12 }), o('time', 'Managing my time', { productivity: 12 })] },
  { id: 'experience', one: true, ask: 'How long have you been working?', options: [
    o('0', 'Not started yet', { basics: 8, interviews: 5 }), o('3', 'Up to 3 years', { basics: 5, communication: 3 }), o('8', '4 to 8 years', { leadership: 4 }), o('15', '9 to 15 years', { leadership: 6, strategy: 4 }), o('more', 'More than 15 years', { strategy: 7, advanced: 4 })] },
  { id: 'depth', one: true, ask: 'How deep should your feed go?', options: [
    o('basics', 'Keep it simple', { basics: 10 }), o('practical', 'Practical, things I can use'), o('deep', 'Go deep', { advanced: 10 })] },
  { id: 'aiuse', one: true, ask: 'How much do you use AI at work?', options: [
    o('never', 'Not yet', { ai: 5, basics: 5 }), o('some', 'Now and then', { ai: 7 }), o('daily', 'Every day', { ai: 9, advanced: 3 }), o('build', 'I build with it', { ai: 10, engineering: 6 }), o('no', 'I would rather see less of it', { ai: -25 })] },
  { id: 'change', ask: 'What do you think will change your industry most?', options: [
    o('ai', 'AI and automation', { ai: 7, operations: 3 }), o('rules', 'New rules and regulation', { government: 8 }), o('customers', 'What customers expect', { sales: 6, product: 4 }), o('costs', 'Costs and supply', { shipping: 4, finance: 5 }), o('startups', 'New competitors', { startups: 8 })] },
  { id: 'block', ask: 'What slows you down most?', options: [
    o('time', 'Not enough time', { productivity: 9 }), o('skills', 'Skills I have not learned yet', { basics: 6 }), o('visibility', 'My work is not noticed', { communication: 9 }), o('direction', 'Not sure what to aim for', { strategy: 6, interviews: 4 }), o('team', 'Getting people aligned', { leadership: 9 })] },
  { id: 'next', ask: 'Which role would you like next?', options: [
    o('senior', 'A more senior version of mine', { advanced: 5, leadership: 5 }), o('manager', 'Managing a team', { leadership: 9 }), o('product', 'Product', { product: 9 }), o('tech', 'Something more technical', { engineering: 7, data: 5 }), o('founder', 'Founder', { startups: 10 }), o('stay', 'I like where I am')] },
];

export type Goal = { id: string; label: string; tags: Tag[]; steps: [string, string, string] };
export const GOALS: Goal[] = [
  { id: 'promotion', label: 'Get promoted', tags: ['leadership', 'communication'], steps: ['Write down three results from this year, each with a number', 'Ask your manager what the next level looks like', 'Take on one piece of work that the next level would own'] },
  { id: 'switch', label: 'Change jobs', tags: ['interviews'], steps: ['Pick two target roles and save five job posts for each', 'Rewrite your résumé around results', 'Do one practice interview out loud'] },
  { id: 'ai', label: 'Get good at AI', tags: ['ai'], steps: ['List three tasks you repeat every week', 'Try an AI tool on one of them and compare the result', 'Write a prompt you can reuse and share it with someone'] },
  { id: 'business', label: 'Start a business', tags: ['startups', 'strategy'], steps: ['Describe the problem in one sentence', 'Talk to five people who have that problem', 'Offer one of them something small they would pay for'] },
  { id: 'lead', label: 'Lead a team well', tags: ['leadership'], steps: ['Hold a one-to-one with no status updates', 'Give one piece of specific praise and one of specific advice', 'Hand over a decision you usually make yourself'] },
  { id: 'speak', label: 'Communicate better', tags: ['communication'], steps: ['Start your next update with the decision you need', 'Cut your next long message by half', 'Ask someone to repeat back what they heard'] },
  { id: 'data', label: 'Work with data', tags: ['data'], steps: ['Choose one number your work should move', 'Find where it is recorded and check it for a week', 'Explain what changed it in two sentences'] },
  { id: 'focus', label: 'Use time better', tags: ['productivity'], steps: ['Note where your hours go for two days', 'Cancel or shorten one regular meeting', 'Block one hour a day for your hardest task'] },
];

const AIMS: Record<string, string[]> = {
  product: ['Own a product area end to end, including its numbers', 'Become the person who knows both the customer and the system', 'Lead a group of product managers'],
  engineering: ['Lead the design of a system others build on', 'Move into product with a technical edge', 'Become the go-to person for automating work in your team'],
  operations: ['Run a whole site or region', 'Lead the move from manual to automated processes', 'Move into product, building the tools you wish you had'],
  sales: ['Own a market or a major account', 'Lead go-to-market for a new product', 'Build a team with its own target'],
  data: ['Own the metrics a leadership team runs on', 'Lead a data or AI product', 'Become the specialist for your industry’s data'],
  design: ['Own the design of a full product', 'Lead a design team', 'Move into product with a strong user focus'],
  people: ['Lead managers, not only individuals', 'Run a business unit', 'Coach the next generation of leads'],
  student: ['Get an internship in the industry you picked', 'Build one project you can show in interviews', 'Learn one tool well enough to teach it'],
};

/** By question. Several choices are kept as their IDs with commas between. */
export type Answers = Record<string, string>;
export const picks = (a: Answers, q: string): string[] => (a[q] ? a[q].split(',') : []);
/** Checks what was chosen and puts it in the order of the options. Null when any of it is unknown. */
export function answer(q: string, chosen: unknown): string | null {
  const question = QUESTIONS.find((x) => x.id === q), list = [...new Set(Array.isArray(chosen) ? chosen : [chosen])];
  if (!question || !list.length || (question.one && list.length > 1) || !list.every((c) => question.options.some((o) => o.id === c))) return null;
  return question.options.filter((o) => list.includes(o.id)).map((o) => o.id).join(',');
}
export const option = (q: string, a: string) => QUESTIONS.find((x) => x.id === q)?.options.find((x) => x.id === a);
export const unanswered = (a: Answers) => QUESTIONS.filter((x) => !a[x.id]);
export function aims(a: Answers): string[] | null {
  const all = picks(a, 'role').flatMap((r, _, roles) => (AIMS[r] ?? []).slice(0, roles.length > 1 ? 2 : 3));
  return all.length ? [...new Set(all)].slice(0, 5) : null;
}

export function weights(answers: Answers, goals: string[]): Record<string, number> {
  const out: Record<string, number> = {};
  const add = (w: Weights) => { for (const [k, v] of Object.entries(w)) out[k] = Math.max(-30, Math.min(24, (out[k] ?? 0) + v)); };
  for (const k of Object.keys(answers)) for (const v of picks(answers, k)) add(option(k, v)?.w ?? {});
  for (const g of goals) add(Object.fromEntries((GOALS.find((x) => x.id === g)?.tags ?? []).map((t) => [t, 7])));
  return out;
}

/** One line in Settings that says what the feed leans towards. */
export function tuned(a: Answers, goals: string[]): string {
  const top = Object.entries(weights(a, goals)).filter(([k, v]) => v >= 7 && k in TAGS && k !== 'basics' && k !== 'advanced').sort((x, y) => y[1] - x[1]).slice(0, 2).map(([k]) => TAGS[k as Tag]);
  return top.length ? `Your feed leans towards ${top.map((t, i) => (t === 'AI' ? t : t[0].toLowerCase() + t.slice(1))).join(' and ')}` : 'Your feed is not personal yet';
}

const INDUSTRY: Record<string, string> = { shipping: 'shipping and logistics', software: 'software industry', finance: 'banking and finance', retail: 'retail and e-commerce', manufacturing: 'manufacturing', health: 'healthcare industry', education: 'education sector', media: 'media and marketing', energy: 'energy industry', government: 'public sector' };
const WANT: Record<string, string> = { 'skill:communication': 'communication skills at work', 'skill:strategy': 'strategic thinking', 'skill:data': 'data analysis skills', 'skill:ai': 'how to use AI at work', 'skill:leadership': 'leadership skills', 'skill:time': 'time management at work',
  'goal:promotion': 'how to get promoted', 'goal:switch': 'job interview advice', 'goal:ai': 'how to use AI at work', 'goal:business': 'how to start a business', 'goal:expert': 'career growth', 'goal:lead': 'how to lead a team', 'role:product': 'product management', 'role:engineering': 'software engineering', 'role:operations': 'operations management', 'role:sales': 'sales and marketing strategy', 'role:data': 'data analytics', 'role:design': 'product design', 'role:people': 'people management', 'role:student': 'career advice for students' };
export type Query = { text: string; length: 'short' | 'medium'; topicId?: number };

/** What to look for on YouTube for one person: their answers first, then the topics they chose, a different one each day. */
export function searches(a: Answers, topics: { id: number; name: string }[], day: number): Query[] {
  const wants = [...new Set(['skill', 'goal', 'role'].flatMap((k) => picks(a, k).map((v) => WANT[`${k}:${v}`])).filter(Boolean))];
  const fields = picks(a, 'industry').map((v) => INDUSTRY[v]).filter(Boolean), field = fields[day % (fields.length || 1)], style = picks(a, 'style');
  const out: Query[] = [];
  if (wants[0]) out.push({ text: wants[(day + 1) % wants.length], length: 'short' });
  if (wants[day % (wants.length || 1)] && field) out.push({ text: `${wants[day % wants.length]} in ${field}`, length: 'medium' });
  if (field) out.push({ text: `${field} explained`, length: 'short' }, { text: `future of ${field}`, length: 'medium' });
  for (let i = 0; out.length < 5 && i < Math.min(topics.length, 4); i++) { const t = topics[(day + i) % topics.length]; out.push({ text: `${t.name} explained`, length: i % 2 ? 'medium' : 'short', topicId: t.id }); }
  const only = style.includes('mix') || (style.includes('short') && style.includes('long')) ? null : style.includes('short') ? 'short' : style.includes('long') ? 'medium' : null;
  return out.slice(0, 5).map((q) => ({ ...q, length: only ?? q.length }));
}
