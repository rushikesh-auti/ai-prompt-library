import { beforeEach, describe, expect, it, vi } from "vitest";
import { apiClient } from "./apiClient";
import { createPlaygroundExecution } from "./playgroundApi";

vi.mock("./apiClient", () => ({
  apiClient: { post: vi.fn() },
}));

describe("playground API", () => {
  beforeEach(() => vi.clearAllMocks());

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
});
