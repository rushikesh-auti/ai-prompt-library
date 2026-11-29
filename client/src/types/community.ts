import type { Category, PromptVariable, StructuredPrompt, AIProvider, EvaluationCriterion } from "./prompt";

export interface CommunityCreator {
  _id: string;
  name: string;
  createdAt: string;
}

export interface CommunityPrompt {
  _id: string;
  title: string;
  content: string;
  structuredPrompt?: StructuredPrompt | null;
  evaluationCriteria?: EvaluationCriterion[];
  category: Category;
  tags: string[];
  description: string;
  isTemplate: boolean;
  variables: PromptVariable[];
  provider: AIProvider | null;
  model: string;
  temperature: number | null;
  isSample: boolean;
  visibility: "private" | "public";
  publishedAt: string | null;
  createdAt: string;
  likeCount: number;
  copyCount: number;
  copiedFrom?: string | null;
  copiedFromCreatorName?: string;
  creator: CommunityCreator | null;
  likedByMe: boolean;
  bookmarkedByMe: boolean;
  myRating: number | null;
  ratings?: { count: number; average: number | null };
}

export interface CommunityPage {
  prompts: CommunityPrompt[];
  total: number;
  page: number;
  limit: number;
  pages: number;
}

export interface CommunityComment {
  _id: string;
  prompt: string;
  author: { _id: string; name: string };
  content: string;
  createdAt: string;
  updatedAt: string;
}

export interface CommunityCreatorProfile {
  creator: CommunityCreator;
  stats: { promptCount: number; likeCount: number; copyCount: number };
}

export interface CommunityQuery {
  search?: string;
  category?: Category;
  tag?: string;
  sort?: "newest" | "likes" | "copies";
  page?: number;
  limit?: number;
}

export interface CommunityInteractionResult {
  liked?: boolean;
  bookmarked?: boolean;
  rating?: number;
  likeCount: number;
  copyCount: number;
}
