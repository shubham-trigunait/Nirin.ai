import { SHORTS } from './shorts';
import { tagByWords } from './classify';
import { COLORS, DEFAULT_TOPICS, MORE_TOPICS } from './defaults';

const MARKETS = MORE_TOPICS.find((t) => t.name === 'Markets and trading')!;

type Row = Record<string, any>;
type Runner = { query(sql: string, params?: unknown[]): Promise<Row[]>; exec(sql: string): Promise<void> };

const SCHEMA = `
create table if not exists topics (
  id serial primary key, name text not null unique, description text not null default '',
  keywords text not null default '', color text not null);
create table if not exists sources (
  id serial primary key, kind text not null, value text not null,
  topic_id int references topics(id) on delete set null, enabled boolean not null default true,
  last_run timestamptz, last_status text, unique (kind, value));
create table if not exists items (
  id serial primary key, platform text not null, url text not null unique, title text not null,
  excerpt text not null default '', creator text not null, creator_url text, thumb text, embed_id text,
  format text not null, topic_id int references topics(id) on delete set null,
  score int not null default 0, reason text not null default '',
  status text not null default 'published',
  published_at timestamptz not null, created_at timestamptz not null default now(),
  refreshed_at timestamptz not null default now());
create index if not exists items_live on items (status, topic_id, format);
create table if not exists reactions (
  item_id int not null references items(id) on delete cascade, visitor text not null,
  vote int not null default 0, saved boolean not null default false,
  updated_at timestamptz not null default now(), primary key (item_id, visitor));
create table if not exists runs (
  id serial primary key, started_at timestamptz not null default now(), finished_at timestamptz, summary text);
-- Supabase exposes public tables over its own API. This blocks that path; the app's owner connection is unaffected.
alter table topics enable row level security;
alter table sources enable row level security;
alter table items enable row level security;
alter table reactions enable row level security;
alter table runs enable row level security;
`;

/** Safe to run more than once. Runs by itself the first time a newer version of the app connects. */
const UPGRADE = `
select pg_advisory_xact_lock(7341);
alter table items add column if not exists tags text not null default '';
alter table items add column if not exists bullets text;
alter table items add column if not exists summary_by text;
alter table items add column if not exists judged_by text not null default 'keywords';
update topics set color = case color when '#F5B324' then '#F7B9CD' when '#86B6F4' then '#C9B3F2' when '#57BFA3' then '#F5D9A6' when '#F594A6' then '#EBA9D0' when '#B9A0F5' then '#B3A4EC' when '#F28C52' then '#F6C3A9' when '#A9C65B' then '#DDBFEA' when '#7CC8D8' then '#EFD0B8' else color end;
create table if not exists follows (
  visitor text not null, platform text not null, handle text not null, label text not null, url text not null,
  via text not null default 'added', last_run timestamptz, created_at timestamptz not null default now(),
  primary key (visitor, platform, handle));
create table if not exists views (
  visitor text not null, item_id int not null references items(id) on delete cascade,
  at timestamptz not null default now(), primary key (visitor, item_id));
create table if not exists profiles (
  visitor text primary key, topics text not null default '[]', answers text not null default '{}',
  goals text not null default '{}', created_at timestamptz not null default now(), updated_at timestamptz not null default now());
alter table follows enable row level security;
alter table views enable row level security;
alter table profiles enable row level security;
`;

/** Second upgrade: people's own connected accounts, and what was found for each person. */
const UPGRADE_2 = `
select pg_advisory_xact_lock(7342);
create table if not exists connections (
  visitor text not null, platform text not null, name text not null default '', secret text not null,
  state text not null default 'working', note text not null default '', found int not null default 0,
  synced_at timestamptz, searched_at timestamptz, created_at timestamptz not null default now(), primary key (visitor, platform));
create table if not exists picks (
  visitor text not null, item_id int not null references items(id) on delete cascade,
  created_at timestamptz not null default now(), primary key (visitor, item_id));
alter table connections enable row level security;
alter table picks enable row level security;
`;

/** Third upgrade: accounts, and a private address for saving links from other apps. users.id is the same ID the rest of a person's data uses. */
const UPGRADE_3 = `
select pg_advisory_xact_lock(7343);
create table if not exists users (
  id text primary key, name text not null default '', gender text not null default '', born date,
  city text not null default '', country text not null default '', joined_at timestamptz, created_at timestamptz not null default now());
create table if not exists identities (
  provider text not null, subject text not null, label text not null, email text, user_id text not null references users(id) on delete cascade,
  created_at timestamptz not null default now(), primary key (provider, subject));
create index if not exists identities_user on identities (user_id);
create table if not exists sessions (
  token text primary key, user_id text not null references users(id) on delete cascade,
  created_at timestamptz not null default now(), expires_at timestamptz not null);
create table if not exists attempts (what text not null, at timestamptz not null default now());
create index if not exists attempts_what on attempts (what, at);
create table if not exists email_codes (email text primary key, code text not null, tries int not null default 0, expires_at timestamptz not null);
create table if not exists share_keys (visitor text primary key, key text not null unique, used_at timestamptz);
alter table users enable row level security;
alter table identities enable row level security;
alter table sessions enable row level security;
alter table attempts enable row level security;
alter table email_codes enable row level security;
alter table share_keys enable row level security;
`;

/** Fourth upgrade: several accounts per connector, and newsletters that only their owner sees. 'source' is the connection something came from. */
const UPGRADE_4 = `
select pg_advisory_xact_lock(7344);
alter table connections add column if not exists id text not null default gen_random_uuid()::text;
alter table connections add column if not exists account text not null default '';
alter table connections add column if not exists holder text not null default '';
alter table connections drop constraint if exists connections_pkey;
alter table connections add primary key (id);
alter table follows add column if not exists source text not null default '';
alter table picks add column if not exists source text not null default '';
alter table items add column if not exists owner text;
alter table items add column if not exists source text;
alter table items add column if not exists ref text;
create index if not exists items_owner on items (owner, source) where owner is not null;
create unique index if not exists connections_account on connections (visitor, platform, account);
`;

/** Fifth upgrade: Supabase's public roles keep no rights at all on these tables, now or on later ones. */
const UPGRADE_5 = `
do $$ declare r text; begin
  foreach r in array array['anon', 'authenticated'] loop
    if exists (select 1 from pg_roles where rolname = r) then
      execute format('revoke all on all tables in schema public from %I', r);
      execute format('revoke all on all sequences in schema public from %I', r);
      execute format('alter default privileges in schema public revoke all on tables from %I', r);
      execute format('alter default privileges in schema public revoke all on sequences from %I', r);
    end if;
  end loop;
end $$;
`;

/**
 * Sixth upgrade: topics people add for themselves. A topic with an owner, its sources and what was found for it are only ever used for that person.
 * 'finds' remembers every address judged for such a topic. Ones that were not good enough have no item.
 */
const UPGRADE_6 = `
select pg_advisory_xact_lock(7346);
alter table topics add column if not exists owner text;
alter table topics add column if not exists state text not null default 'ready';
alter table topics add column if not exists checked_at timestamptz;
alter table topics add column if not exists created_at timestamptz not null default now();
alter table topics drop constraint if exists topics_name_key;
create unique index if not exists topics_name on topics (coalesce(owner, ''), lower(name));
create table if not exists topic_sources (
  topic_id int not null references topics(id) on delete cascade, kind text not null, value text not null, last_status text,
  primary key (topic_id, kind, value));
create table if not exists finds (
  topic_id int not null references topics(id) on delete cascade, url text not null, item_id int references items(id) on delete set null,
  score int not null default 0, reason text not null default '', created_at timestamptz not null default now(), primary key (topic_id, url));
create index if not exists finds_item on finds (item_id) where item_id is not null;
alter table topic_sources enable row level security;
alter table finds enable row level security;
insert into sources (kind, value, topic_id) select 'feed', v, t.id from topics t, unnest(array['https://inc42.com/feed/', 'https://www.notboring.co/feed', 'https://fs.blog/feed/', 'https://www.ycombinator.com/blog/rss/']) v
  where t.owner is null and t.name = 'Business and startups' on conflict do nothing;
`;

/** Seventh upgrade: plain counts that hold nothing about anyone. 'google_access' is how many Google accounts have ever allowed YouTube or Gmail. */
const UPGRADE_7 = `
select pg_advisory_xact_lock(7347);
create table if not exists tally (name text primary key, n int not null default 0);
alter table tally enable row level security;
insert into tally (name, n) select 'google_access', count(distinct coalesce(nullif(holder, ''), id)) from connections on conflict do nothing;
`;

/** Eighth upgrade: an item can belong to a second topic. 'sorted' marks the ones judged since then. Sources that did not work are replaced. */
const UPGRADE_8 = `
select pg_advisory_xact_lock(7348);
alter table items add column if not exists topic2 int references topics(id) on delete set null;
alter table items add column if not exists sorted boolean not null default false;
create index if not exists items_topic2 on items (topic2) where topic2 is not null;
delete from sources where kind = 'feed' and value in ('https://www.consultancy.uk/rss/news', 'https://igotanoffer.com/blogs/mckinsey-case-interview-blog.atom', 'https://medium.com/feed/tag/consulting', 'https://www.gong.io/feed/', 'https://www.saleshacker.com/feed/', 'https://www.sportspromedia.com/feed/', 'https://www.sportsbusinessjournal.com/RSS.aspx', 'https://www.hrbartender.com/feed/', 'https://zenhabits.net/feed/', 'https://www.bps.org.uk/rss.xml', 'https://avc.com/feed/');
insert into sources (kind, value, topic_id) select 'feed', v.url, t.id from (values
  ('Consulting', 'https://www.consultingsuccess.com/feed'), ('Sales', 'https://salesgravy.com/feed/'), ('Sales', 'https://www.salesforce.com/blog/feed/'), ('Sports management', 'https://huddleup.substack.com/feed'), ('Sports management', 'https://www.insideworldfootball.com/feed/'), ('Human resources', 'https://www.askamanager.org/feed'), ('Human resources', 'https://joshbersin.com/feed/'), ('Productivity', 'https://www.scotthyoung.com/blog/feed/'), ('Productivity', 'https://www.asianefficiency.com/feed/'), ('Psychology', 'https://www.spring.org.uk/feed'), ('Venture capital', 'https://hunterwalk.com/feed/'), ('Data and analytics', 'https://seattledataguy.substack.com/feed'), ('Data and analytics', 'https://statmodeling.stat.columbia.edu/feed/')) v(name, url) join topics t on t.name = v.name and t.owner is null on conflict do nothing;
update topics set checked_at = null where owner is null and name in ('Consulting', 'Sales', 'Sports management', 'Human resources', 'Productivity', 'Psychology', 'Venture capital', 'Data and analytics');
`;

/** Ninth upgrade: when someone added each topic, so that a new one can come first for a few days. */
const UPGRADE_9 = `
select pg_advisory_xact_lock(7349);
alter table profiles add column if not exists added text not null default '{}';
`;

/** Tenth upgrade: usernames and pictures, and saved things that people share with everyone. All of it goes when its person does. */
const UPGRADE_10 = `
select pg_advisory_xact_lock(7350);
alter table users add column if not exists username text;
alter table users add column if not exists photo text not null default '';
create unique index if not exists users_username on users (lower(username));
create table if not exists photos (id text primary key, user_id text not null unique references users(id) on delete cascade, data text not null);
create table if not exists shares (
  item_id int not null references items(id) on delete cascade, visitor text not null references users(id) on delete cascade,
  topic_id int references topics(id) on delete cascade, state text not null default 'on', created_at timestamptz not null default now(), primary key (item_id, visitor));
create index if not exists shares_visitor on shares (visitor, created_at);
create table if not exists reports (
  item_id int not null references items(id) on delete cascade, visitor text not null references users(id) on delete cascade, created_at timestamptz not null default now(), primary key (item_id, visitor));
create table if not exists mutes (
  visitor text not null references users(id) on delete cascade, other text not null references users(id) on delete cascade, primary key (visitor, other));
alter table photos enable row level security;
alter table shares enable row level security;
alter table reports enable row level security;
alter table mutes enable row level security;
`;

/** Eleventh upgrade: official and market sources, and a topic for markets. Runs after the topics exist. Only sources whose terms or robots.txt do not forbid it. */
const UPGRADE_11 = `
select pg_advisory_xact_lock(7351);
insert into topics (name, description, keywords, color) select 'Markets and trading', '${MARKETS.description}', '${MARKETS.keywords}', '${COLORS[3]}'
  where not exists (select 1 from tally where name = 'market_sources') on conflict do nothing;
insert into sources (kind, value, topic_id) select 'feed', v.url, t.id from (values
  ('Business and startups', 'https://finshots.in/rss/'), ('Finance', 'https://www.rbi.org.in/pressreleases_rss.xml'), ('Finance', 'https://www.ecb.europa.eu/rss/press.html'), ('Finance', 'https://www.bis.org/doclist/cbspeeches.rss'), ('Economics', 'https://libertystreeteconomics.newyorkfed.org/feed/'), ('Economics', 'https://bankunderground.co.uk/feed/'), ('Economics', 'https://fred.stlouisfed.org/blog/rss'), ('Economics', 'https://www.federalreserve.gov/feeds/speeches.xml'), ('Economics', 'https://www.wto.org/library/rss/latest_news_e.xml'), ${MARKETS.sources.map(([, url]) => `('Markets and trading', '${url}')`).join(', ')}) v(name, url)
  join topics t on t.name = v.name and t.owner is null where not exists (select 1 from tally where name = 'market_sources') on conflict do nothing;
insert into tally (name, n) values ('market_sources', 1) on conflict do nothing;
`;

/** Twelfth upgrade: two YouTube channels. Market posts turned down by stricter rules are looked at again, and topics with new sources are filled soon. */
const UPGRADE_12 = `
select pg_advisory_xact_lock(7352);
insert into sources (kind, value, topic_id) select 'yt_channel', v.id, t.id from (values ('Business and startups', 'UCB_x_yWjqNgaxQKuKd14EpA'), ('Psychology', 'UCZfHu9Du_vkVPBu8fV6jXuw')) v(name, id)
  join topics t on t.name = v.name and t.owner is null where not exists (select 1 from tally where name = 'two_channels') on conflict do nothing;
delete from items where status = 'rejected' and owner is null and url ~ '^https://(www\\.)?(wolfstreet|quantpedia|alphaarchitect|thedailybrief\\.zerodha)\\.com/' and not exists (select 1 from tally where name = 'two_channels');
update sources set last_status = null where value in ('https://wolfstreet.com/feed/', 'https://quantpedia.com/feed/', 'https://alphaarchitect.com/feed/', 'https://thedailybrief.zerodha.com/feed') and not exists (select 1 from tally where name = 'two_channels');
update topics set checked_at = null where owner is null and name in ('Markets and trading', 'Finance', 'Economics', 'Business and startups') and not exists (select 1 from tally where name = 'two_channels');
insert into tally (name, n) values ('two_channels', 1) on conflict do nothing;
`;

/** Thirteenth upgrade: topic colours that suit the light blue look. Colours the owner chose stay. */
const UPGRADE_13 = `
select pg_advisory_xact_lock(7353);
update topics set color = case color when '#F7B9CD' then '#9FD3F8' when '#C9B3F2' then '#A5E0E8' when '#F5D9A6' then '#F5DFAE' when '#EBA9D0' then '#F6C4D2' when '#B3A4EC' then '#BCCBF5' when '#F6C3A9' then '#F8CDB4' when '#DDBFEA' then '#B4E3CF' when '#EFD0B8' then '#C6DFF3' else color end where not exists (select 1 from tally where name = 'blue_look');
insert into tally (name, n) values ('blue_look', 1) on conflict do nothing;
`;

/** Fourteenth upgrade: daily progress. 'learned' is each finished post, once. 'days' is the time spent, and whether the place to stop was shown. Both are kept for 60 days. */
const UPGRADE_14 = `
select pg_advisory_xact_lock(7354);
alter table profiles add column if not exists daily int not null default 10;
create table if not exists learned (
  visitor text not null, item_id int not null references items(id) on delete cascade, day date not null, at timestamptz not null default now(), primary key (visitor, item_id));
create index if not exists learned_day on learned (visitor, day);
create table if not exists days (
  visitor text not null, day date not null, seconds int not null default 0, rested boolean not null default false, primary key (visitor, day));
alter table learned enable row level security;
alter table days enable row level security;
`;

/** Fifteenth upgrade: a search for Shorts in every topic. Topics with a YouTube source nobody has read yet are filled as soon as someone uses the app. */
const UPGRADE_15 = `
select pg_advisory_xact_lock(7355);
insert into sources (kind, value, topic_id) select 'yt_shorts', v.query, t.id from (values ${Object.entries(SHORTS).map(([n, v]) => `('${n}', '${v}')`).join(', ')}) v(name, query)
  join topics t on t.name = v.name and t.owner is null where not exists (select 1 from tally where name = 'more_shorts') on conflict do nothing;
update sources set last_status = null where kind in ('yt_shorts', 'yt_videos', 'yt_channel') and last_run is null and not exists (select 1 from tally where name = 'more_shorts');
update topics t set checked_at = null where owner is null and exists (select 1 from sources s where s.topic_id = t.id and s.kind in ('yt_shorts', 'yt_videos', 'yt_channel')) and not exists (select 1 from tally where name = 'more_shorts');
insert into tally (name, n) values ('more_shorts', 1) on conflict do nothing;
`;

/** Sixteenth upgrade: how long someone stayed on a post, and whether they called it useful. Empty means not known. Cleared after 60 days. */
const UPGRADE_16 = `
select pg_advisory_xact_lock(7356);
alter table views add column if not exists stay real;
alter table views add column if not exists useful boolean;
`;

/** Seventeenth upgrade: older videos that are still worth watching, and when each topic was last looked through for them. */
const UPGRADE_17 = `
select pg_advisory_xact_lock(7357);
alter table items add column if not exists lasting boolean not null default false;
alter table topics add column if not exists explored int not null default 0;
alter table topics add column if not exists explored_at timestamptz;
`;

async function connect(): Promise<Runner> {
  if (process.env.DATABASE_URL) {
    const postgres = (await import('postgres')).default;
    // Always encrypted, unless the database is on this computer.
    // prepare:false keeps this compatible with Supabase and Neon connection poolers.
    const sql = postgres(process.env.DATABASE_URL, { ssl: /@(localhost|127\.0\.0\.1|\[::1\])[:/]/.test(process.env.DATABASE_URL) ? false : 'require', prepare: false, max: 4, idle_timeout: 20, onnotice: () => {} });
    return {
      query: async (text, params = []) => [...(await sql.unsafe(text, params as any[]))],
      exec: async (text) => { await sql.unsafe(text); },
    };
  }
  if (process.env.VERCEL) throw new Error('DATABASE_URL is not set. Add it in your Vercel project settings, then redeploy.');
  const { PGlite } = await import('@electric-sql/pglite');
  const lite = new PGlite(process.env.PGLITE_DIR || './.data');
  return {
    query: async (text, params = []) => (await lite.query(text, params as any[])).rows as Row[],
    exec: async (text) => { await lite.exec(text); },
  };
}

async function seed(db: Runner, topics: typeof DEFAULT_TOPICS, from: number) {
  for (const [i, t] of topics.entries()) {
    const [row] = await db.query(`insert into topics (name, description, keywords, color) values ($1,$2,$3,$4)
      on conflict (coalesce(owner, ''), lower(name)) do update set name = excluded.name returning id`, [t.name, t.description, t.keywords, COLORS[(from + i) % COLORS.length]]);
    for (const [kind, value] of t.sources) await db.query('insert into sources (kind, value, topic_id) values ($1,$2,$3) on conflict do nothing', [kind, value, row.id]);
  }
}

async function init(): Promise<Runner> {
  const db = await connect();
  const [{ ready }] = await db.query(`select to_regclass('public.runs') is not null as ready`);
  if (!ready) await db.exec(SCHEMA);
  const [{ current }] = await db.query(`select to_regclass('public.profiles') is not null as current`);
  if (!current) await db.exec(UPGRADE);
  const [{ linked }] = await db.query(`select to_regclass('public.connections') is not null as linked`);
  if (!linked) await db.exec(UPGRADE_2);
  const [{ accounts }] = await db.query(`select to_regclass('public.share_keys') is not null as accounts`);
  if (!accounts) await db.exec(UPGRADE_3);
  const [{ several }] = await db.query(`select to_regclass('public.connections_account') is not null as several`);
  if (!several) await db.exec(UPGRADE_4);
  const [{ open }] = await db.query(`select exists (select 1 from pg_roles where rolname in ('anon', 'authenticated') and has_table_privilege(oid, 'public.users', 'TRUNCATE')) as open`);
  if (open) await db.exec(UPGRADE_5);
  const [{ own }] = await db.query(`select to_regclass('public.finds') is not null as own`);
  if (!own) await db.exec(UPGRADE_6 + UPGRADE_5);
  const [{ counted }] = await db.query(`select to_regclass('public.tally') is not null as counted`);
  if (!counted) await db.exec(UPGRADE_7 + UPGRADE_5);
  const [{ twice }] = await db.query(`select to_regclass('public.items_topic2') is not null as twice`);
  if (!twice) await db.exec(UPGRADE_8);
  const [{ dated }] = await db.query(`select exists (select 1 from information_schema.columns where table_schema='public' and table_name='profiles' and column_name='added') as dated`);
  if (!dated) await db.exec(UPGRADE_9);
  const [{ social }] = await db.query(`select to_regclass('public.mutes') is not null as social`);
  if (!social) await db.exec(UPGRADE_10 + UPGRADE_5);
  // Items from before tags existed get them from their words, so that answers and Ideas work for them too.
  for (const i of await db.query(`select id, title, excerpt from items where tags = '' limit 500`)) {
    await db.query('update items set tags=$2 where id=$1', [i.id, tagByWords(`${i.title} ${i.excerpt}`) || ' none ']);
  }
  const [{ n }] = await db.query('select count(*)::int as n from topics where owner is null');
  const [{ wider }] = await db.query(`select exists (select 1 from tally where name='wider_topics') as wider`);
  if (!wider) {
    if (n === 0) await seed(db, DEFAULT_TOPICS, 0);
    else {
      // 'Everything' meant the topics of the time. People keep those rather than waking up to twenty more.
      await db.query(`update profiles p set topics = (select json_agg(t.id order by t.id)::text from topics t where t.owner is null or t.owner = p.visitor) where topics = '[]'`);
      await db.query(`update topics set name='AI' where owner is null and name='AI and technology' and not exists (select 1 from topics where owner is null and lower(name)='ai')`);
    }
    await seed(db, MORE_TOPICS, n || DEFAULT_TOPICS.length);
    await db.query(`insert into tally (name, n) values ('wider_topics', 1) on conflict do nothing`);
  }
  const [{ market }] = await db.query(`select exists (select 1 from tally where name='market_sources') as market`);
  if (!market) await db.exec(UPGRADE_11);
  const [{ channels }] = await db.query(`select exists (select 1 from tally where name='two_channels') as channels`);
  if (!channels) await db.exec(UPGRADE_12);
  const [{ blue }] = await db.query(`select exists (select 1 from tally where name='blue_look') as blue`);
  if (!blue) await db.exec(UPGRADE_13);
  const [{ daily }] = await db.query(`select to_regclass('public.days') is not null as daily`);
  if (!daily) await db.exec(UPGRADE_14 + UPGRADE_5);
  const [{ shorts }] = await db.query(`select exists (select 1 from tally where name='more_shorts') as shorts`);
  if (!shorts) await db.exec(UPGRADE_15);
  const [{ tasted }] = await db.query(`select exists (select 1 from information_schema.columns where table_schema='public' and table_name='views' and column_name='useful') as tasted`);
  if (!tasted) await db.exec(UPGRADE_16);
  const [{ explores }] = await db.query(`select exists (select 1 from information_schema.columns where table_schema='public' and table_name='topics' and column_name='explored_at') as explores`);
  if (!explores) await db.exec(UPGRADE_17);
  return db;
}

const store = globalThis as unknown as { __siftDb?: Promise<Runner> };

export async function q<T = Row>(sql: string, params: unknown[] = []): Promise<T[]> {
  store.__siftDb ??= init().catch((e) => { store.__siftDb = undefined; throw e; });
  return (await (await store.__siftDb).query(sql, params)) as T[];
}
