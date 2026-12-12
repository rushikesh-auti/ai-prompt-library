import { apiClient } from "./apiClient";
import type {
  AIProvider,
  ComparisonProvider,
  PlaygroundComparison,
  PlaygroundExecution,
  PlaygroundExecutionPage,
  PlaygroundExecutionQuery,
} from "../types/prompt";

export interface PlaygroundModelCatalogItem {
  id: string;
  name: string;
  available: boolean;
  capabilities?: string[];
  details?: Record<string, unknown>;
}

export interface PlaygroundModelCatalogProvider {
  id: ComparisonProvider;
  name: string;
  available: boolean;
  message?: string;
  models: PlaygroundModelCatalogItem[];
}

export interface PlaygroundModelCatalog {
  providers: PlaygroundModelCatalogProvider[];
}

export interface ComparisonModelSelection {
  provider: ComparisonProvider;
  model: string;
}

export interface CreatePlaygroundComparisonData {
  promptId: string;
  variableValues: Record<string, string>;
  input: string;
  temperature?: number | null;
  models: ComparisonModelSelection[];
}

export interface CreatePlaygroundExecutionData {
  promptId: string;
  variableValues: Record<string, string>;
  input: string;
  provider?: AIProvider | null;
  model?: string;
  temperature?: number | null;
}

export const createPlaygroundExecution = async (
  data: CreatePlaygroundExecutionData,
): Promise<PlaygroundExecution> =>
  (await apiClient.post<{ data: PlaygroundExecution }>(
    "/playground/executions",
    data,
  )).data.data;

export const getPlaygroundModelCatalog = async (): Promise<PlaygroundModelCatalog> =>
  (await apiClient.get<{ data: PlaygroundModelCatalog }>(
    "/playground/models",
  )).data.data;

export const createPlaygroundComparison = async (
  data: CreatePlaygroundComparisonData,
): Promise<PlaygroundComparison> =>
  (await apiClient.post<{ data: PlaygroundComparison }>(
    "/playground/comparisons",
    data,
  )).data.data;

export const getPlaygroundExecutions = async (
  query: PlaygroundExecutionQuery,
): Promise<PlaygroundExecutionPage> => {
  const response = await apiClient.get<{
    data: PlaygroundExecutionPage["executions"];
    pagination: Omit<PlaygroundExecutionPage, "executions">;
  }>("/playground/executions", { params: query });
  return {
    executions: response.data.data,
    ...response.data.pagination,
  };
};

export const getPlaygroundExecution = async (
  id: string,
): Promise<PlaygroundExecution> =>
  (await apiClient.get<{ data: PlaygroundExecution }>(
    `/playground/executions/${id}`,
  )).data.data;

export const retryPlaygroundExecution = async (
  id: string,
): Promise<PlaygroundExecution> =>
  (await apiClient.post<{ data: PlaygroundExecution }>(
    `/playground/executions/${id}/retry`,
  )).data.data;

export const deletePlaygroundExecution = async (id: string): Promise<void> => {
  await apiClient.delete(`/playground/executions/${id}`);
};
