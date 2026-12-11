import { apiRequest } from "@/api/client";
import type { CreatorPage, CreatorSort, CreatorTopicFacet } from "./creators.types";

export type ListCreatorsParams = {
  topic?: string;
  q?: string;
  sort?: CreatorSort;
  limit?: number;
  cursor?: string | null;
};

export const creatorsApi = {
  list(params: ListCreatorsParams = {}): Promise<CreatorPage> {
    const query = new URLSearchParams();
    if (params.topic) query.set("topic", params.topic);
    if (params.q) query.set("q", params.q);
    if (params.sort) query.set("sort", params.sort);
    if (params.limit != null) query.set("limit", String(params.limit));
    if (params.cursor) query.set("cursor", params.cursor);
    const qs = query.toString();
    return apiRequest<CreatorPage>(qs ? `/api/v1/creators?${qs}` : "/api/v1/creators");
  },

  listTopics(): Promise<CreatorTopicFacet[]> {
    return apiRequest<CreatorTopicFacet[]>("/api/v1/creators/topics");
  },
};
