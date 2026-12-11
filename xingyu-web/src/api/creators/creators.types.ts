export type CreatorSort = "hot" | "followers" | "latest";

export type CreatorLatestWork = {
  id: string;
  title: string;
  type: "ARTICLE" | "SERIES";
  publishedAt?: string | null;
};

export type CreatorSummary = {
  username: string;
  displayName?: string | null;
  avatar?: string | null;
  bio?: string | null;
  followerCount: number;
  articleCount: number;
  seriesCount: number;
  following?: boolean | null;
  owner: boolean;
  topics: string[];
  latestWork?: CreatorLatestWork | null;
  lastActiveAt?: string | null;
};

export type CreatorTopicFacet = {
  slug: string;
  name: string;
  creatorCount: number;
  articleCount: number;
};

export type CreatorPage = {
  items: CreatorSummary[];
  nextCursor?: string | null;
  total?: number | null;
};
