import { apiClient } from "./apiClient";
import type {
  AIProvider,
  PlaygroundExecution,
  PlaygroundExecutionPage,
  PlaygroundExecutionQuery,
} from "../types/prompt";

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
