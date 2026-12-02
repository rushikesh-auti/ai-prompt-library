import { apiClient } from "./apiClient";
import type { AIProvider, PlaygroundExecution } from "../types/prompt";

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
