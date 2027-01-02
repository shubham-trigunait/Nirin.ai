export const FORMATS = {
  short: 'Short video', video: 'Long video', article: 'Article', podcast: 'Podcast', post: 'Post',
} as const;
export type Format = keyof typeof FORMATS;

export const PLATFORMS = {
  youtube: 'YouTube', instagram: 'Instagram', x: 'X', linkedin: 'LinkedIn', web: 'Websites', email: 'Newsletters',
} as const;
export type Platform = keyof typeof PLATFORMS;

/** Every way the daily job can find content. LinkedIn is absent: it has no API for reading others' posts. */
export const SOURCE_KINDS = {
  yt_shorts: { label: 'YouTube Shorts search', hint: 'product management tips', needs: 'YOUTUBE_API_KEY' },
  yt_videos: { label: 'YouTube video search', hint: 'container terminal automation', needs: 'YOUTUBE_API_KEY' },
  yt_channel: { label: 'YouTube channel', hint: '@handle or UC… channel ID', needs: 'YOUTUBE_API_KEY' },
  ig_creator: { label: 'Instagram creator', hint: 'username (business or creator account)', needs: 'INSTAGRAM_TOKEN' },
  x_account: { label: 'X account', hint: 'username', needs: 'X_BEARER_TOKEN' },
  x_search: { label: 'X search', hint: '"product discovery" lang:en', needs: 'X_BEARER_TOKEN' },
  feed: { label: 'Website, blog, newsletter or podcast', hint: 'https://example.com', needs: null },
  hn_search: { label: 'Hacker News search', hint: 'ai agents', needs: null },
} as const;
export type SourceKind = keyof typeof SOURCE_KINDS;

export type Topic = { id: number; name: string; description: string; keywords: string; color: string; owner?: string | null };
export type Source = {
  id: number; kind: SourceKind; value: string; topic_id: number | null; enabled: boolean;
  last_run: Date | null; last_status: string | null;
};
export type Candidate = {
  platform: Platform; url: string; title: string; excerpt: string;
  creator: string; creatorUrl: string | null; thumb: string | null;
  /** Video, reel or post ID for the platform's official embed; audio URL for podcasts. */
  embedId: string | null;
  format: Format; publishedAt: string;
  sourceTopicId?: number | null;
  /** Full text from the feed or video description, used for the summary and then dropped. */
  body?: string;
  /** How often a video was watched, where the platform says. */
  views?: number;
  /** Older, and still worth watching. Kept out of the usual age limits. */
  lasting?: boolean;
  /** Set when the platform itself marks the item as adult. */
  adult?: boolean;
};
export type FeedItem = {
  id: number; platform: Platform; url: string; title: string; excerpt: string; creator: string;
  creator_url: string | null; thumb: string | null; embed_id: string | null; format: Format; reason: string;
  bullets: string[]; summarised: boolean;
  published_at: string; topic: string | null; color: string | null; vote: number; saved: boolean;
  /** Who shared it with everyone, if a person did. */
  shared_by: { username: string; photo: string; mine: boolean; more: number } | null;
  /** Whether the person looking has shared it. */
  posted: boolean;
};
