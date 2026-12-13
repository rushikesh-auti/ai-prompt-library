import { beforeEach, describe, expect, it, vi } from "vitest";
import { apiClient } from "./apiClient";
import {
  createPlaygroundComparison,
  createPlaygroundExecution,
  deletePlaygroundExecution,
  getPlaygroundExecution,
  getPlaygroundExecutions,
  getPlaygroundModelCatalog,
  retryPlaygroundExecution,
} from "./playgroundApi";

vi.mock("./apiClient", () => ({
  apiClient: { delete: vi.fn(), get: vi.fn(), post: vi.fn() },
}));

describe("playground API", () => {
  beforeEach(() => vi.clearAllMocks());

  it("loads the model catalog and submits a comparison", async () => {
    const catalog = {
      providers: [
        {
          id: "google-gemini",
          name: "Google Gemini",
          available: true,
          models: [
            { id: "gemini-3.8-flash", name: "Gemini 3.8 Flash", available: true },
          ],
        },
        {
          id: "ollama",
          name: "Ollama",
          available: true,
          models: [
            { id: "llama3.2:latest", name: "llama3.2:latest", available: true },
          ],
        },
      ],
    };
    vi.mocked(apiClient.get).mockResolvedValue({
      data: { data: catalog },
    } as never);
    await expect(getPlaygroundModelCatalog()).resolves.toEqual(catalog);
    expect(apiClient.get).toHaveBeenCalledWith("/playground/models");

    const comparison = {
      _id: "comparison-1",
      recordType: "comparison",
      status: "partial",
      results: [],
    };
    vi.mocked(apiClient.post).mockResolvedValue({
      data: { data: comparison },
    } as never);
    const request = {
      promptId: "prompt-1",
      variableValues: { topic: "Launch" },
      input: "Keep it concise",
      temperature: 0.4,
      models: [
        { provider: "google-gemini" as const, model: "gemini-3.8-flash" },
        { provider: "ollama" as const, model: "llama3.2:latest" },
      ],
    };
    await expect(createPlaygroundComparison(request)).resolves.toEqual(
      comparison,
    );
    expect(apiClient.post).toHaveBeenCalledWith(
      "/playground/comparisons",
      request,
    );
  });

  it("submits execution input through the authenticated API client", async () => {
    const execution = {
      _id: "execution-1",
      status: "unavailable",
      response: "",
      message: "Provider unavailable",
    };
    vi.mocked(apiClient.post).mockResolvedValue({
      data: { data: execution },
    } as never);

    await expect(
      createPlaygroundExecution({
        promptId: "prompt-1",
        variableValues: { topic: "Launch" },
        input: "Keep it concise",
      }),
    ).resolves.toEqual(execution);
    expect(apiClient.post).toHaveBeenCalledWith(
      "/playground/executions",
      {
        promptId: "prompt-1",
        variableValues: { topic: "Launch" },
        input: "Keep it concise",
      },
    );
  });

  it("requests paginated execution history with validated filter parameters", async () => {
    const page = {
      data: [
        {
          _id: "execution-1",
          promptTitle: "Saved prompt",
          provider: "google-gemini",
          model: "gemini-3.8-flash",
          status: "failed",
          sourceVersion: 2,
          message: "Failed",
          createdAt: "2026-03-01T10:00:00.000Z",
        },
      ],
      pagination: { total: 1, page: 1, limit: 20, pages: 1 },
    };
    vi.mocked(apiClient.get).mockResolvedValue({ data: page } as never);

    await expect(
      getPlaygroundExecutions({
        search: "launch",
        provider: "google-gemini",
        status: "failed",
        page: 1,
        limit: 20,
      }),
    ).resolves.toEqual({
      executions: page.data,
      ...page.pagination,
    });
    expect(apiClient.get).toHaveBeenCalledWith("/playground/executions", {
      params: {
        search: "launch",
        provider: "google-gemini",
        status: "failed",
        page: 1,
        limit: 20,
      },
    });
  });

  it("fetches details, retries a saved execution, and deletes by execution ID", async () => {
    const execution = {
      _id: "execution-1",
      status: "succeeded",
      response: "Retried response",
    };
    vi.mocked(apiClient.get).mockResolvedValue({
      data: { data: execution },
    } as never);
    vi.mocked(apiClient.post).mockResolvedValue({
      data: { data: execution },
    } as never);

    await expect(getPlaygroundExecution("execution-1")).resolves.toEqual(
      execution,
    );
    await expect(retryPlaygroundExecution("execution-1")).resolves.toEqual(
      execution,
    );
    await deletePlaygroundExecution("execution-1");

    expect(apiClient.get).toHaveBeenCalledWith(
      "/playground/executions/execution-1",
    );
    expect(apiClient.post).toHaveBeenCalledWith(
      "/playground/executions/execution-1/retry",
    );
    expect(apiClient.delete).toHaveBeenCalledWith(
      "/playground/executions/execution-1",
    );
  });
});
