import { apiClient } from "./apiClient";
import type {
  CommunityComment,
  CommunityCreatorProfile,
  CommunityInteractionResult,
  CommunityPage,
  CommunityPrompt,
  CommunityQuery,
} from "../types/community";

interface PageResponse<T> {
  success: boolean;
  count: number;
  data: T[];
  pagination: { total: number; page: number; limit: number; pages: number };
}

const pageFromResponse = <T>(response: PageResponse<T>): {
  items: T[];
  total: number;
  page: number;
  limit: number;
  pages: number;
} => ({
  items: response.data,
  total: response.pagination.total,
  page: response.pagination.page,
  limit: response.pagination.limit,
  pages: response.pagination.pages,
});

export const getCommunityPrompts = async (
  query: CommunityQuery = {},
): Promise<CommunityPage> => {
  const response = await apiClient.get<PageResponse<CommunityPrompt>>("/explore", {
    params: query,
  });
  const page = pageFromResponse(response.data);
  return {
    prompts: page.items,
    total: page.total,
    page: page.page,
    limit: page.limit,
    pages: page.pages,
  };
};

export const getCommunityPrompt = async (id: string): Promise<CommunityPrompt> =>
  (await apiClient.get<{ data: CommunityPrompt }>(`/explore/${id}`)).data.data;

export const getCreatorProfile = async (
  id: string,
): Promise<CommunityCreatorProfile> =>
  (await apiClient.get<{ data: CommunityCreatorProfile }>(`/creators/${id}`)).data.data;

export const getCreatorPrompts = async (
  id: string,
  query: CommunityQuery = {},
): Promise<CommunityPage> => {
  const response = await apiClient.get<PageResponse<CommunityPrompt>>(
    `/creators/${id}/prompts`,
    { params: query },
  );
  const page = pageFromResponse(response.data);
  return {
    prompts: page.items,
    total: page.total,
    page: page.page,
    limit: page.limit,
    pages: page.pages,
  };
};

export const getBookmarkedPrompts = async (
  query: Pick<CommunityQuery, "page" | "limit"> = {},
): Promise<CommunityPage> => {
  const response = await apiClient.get<PageResponse<CommunityPrompt>>(
    "/community/bookmarks",
    { params: query },
  );
  const page = pageFromResponse(response.data);
  return {
    prompts: page.items,
    total: page.total,
    page: page.page,
    limit: page.limit,
    pages: page.pages,
  };
};

export const copyCommunityPrompt = async (id: string): Promise<void> => {
  await apiClient.post(`/community/prompts/${id}/copies`);
};

export const setCommunityLike = async (
  id: string,
  enabled: boolean,
): Promise<CommunityInteractionResult> =>
  (await apiClient.put<{ data: CommunityInteractionResult }>(
    `/community/prompts/${id}/like`,
    { enabled },
  )).data.data;

export const setCommunityBookmark = async (
  id: string,
  enabled: boolean,
): Promise<CommunityInteractionResult> =>
  (await apiClient.put<{ data: CommunityInteractionResult }>(
    `/community/prompts/${id}/bookmark`,
    { enabled },
  )).data.data;

export const setCommunityRating = async (
  id: string,
  rating: number,
): Promise<{ rating: number; summary: { count: number; average: number | null } }> =>
  (await apiClient.put<{
    data: { rating: number; summary: { count: number; average: number | null } };
  }>(`/community/prompts/${id}/rating`, { rating })).data.data;

export const getCommunityComments = async (
  id: string,
  page = 1,
  limit = 20,
): Promise<{ comments: CommunityComment[]; total: number; pages: number }> => {
  const response = await apiClient.get<PageResponse<CommunityComment>>(
    `/community/prompts/${id}/comments`,
    { params: { page, limit } },
  );
  return {
    comments: response.data.data,
    total: response.data.pagination.total,
    pages: response.data.pagination.pages,
  };
};

export const createCommunityComment = async (
  id: string,
  content: string,
): Promise<CommunityComment> =>
  (await apiClient.post<{ data: CommunityComment }>(
    `/community/prompts/${id}/comments`,
    { content },
  )).data.data;

export const updateCommunityComment = async (
  id: string,
  commentId: string,
  content: string,
): Promise<CommunityComment> =>
  (await apiClient.put<{ data: CommunityComment }>(
    `/community/prompts/${id}/comments/${commentId}`,
    { content },
  )).data.data;

export const deleteCommunityComment = async (
  id: string,
  commentId: string,
): Promise<void> => {
  await apiClient.delete(`/community/prompts/${id}/comments/${commentId}`);
};

export const reportCommunityPrompt = async (
  id: string,
  data: { reason: string; details: string },
): Promise<void> => {
  await apiClient.post(`/community/prompts/${id}/reports`, data);
};
