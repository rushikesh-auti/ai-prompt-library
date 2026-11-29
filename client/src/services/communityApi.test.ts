import { beforeEach, describe, expect, it, vi } from "vitest";
import { apiClient } from "./apiClient";
import { getCommunityPrompts, setCommunityLike } from "./communityApi";

vi.mock("./apiClient", () => ({
  apiClient: {
    get: vi.fn(),
    put: vi.fn(),
  },
}));

describe("community API", () => {
  beforeEach(() => vi.clearAllMocks());

  it("requests server-paginated public discovery results", async () => {
    vi.mocked(apiClient.get).mockResolvedValue({
      data: {
        success: true,
        count: 21,
        data: [{ _id: "prompt-1", title: "Public prompt" }],
        pagination: { total: 21, page: 2, limit: 9, pages: 3 },
      },
    } as Awaited<ReturnType<typeof apiClient.get>>);

    await expect(
      getCommunityPrompts({
        search: "writing",
        category: "Marketing",
        tag: "email",
        sort: "likes",
        page: 2,
        limit: 9,
      }),
    ).resolves.toMatchObject({ total: 21, page: 2, pages: 3 });
    expect(apiClient.get).toHaveBeenCalledWith("/explore", {
      params: {
        search: "writing",
        category: "Marketing",
        tag: "email",
        sort: "likes",
        page: 2,
        limit: 9,
      },
    });
  });

  it("sends an explicit idempotent like state", async () => {
    vi.mocked(apiClient.put).mockResolvedValue({
      data: { data: { liked: true, likeCount: 6, copyCount: 2 } },
    } as Awaited<ReturnType<typeof apiClient.put>>);
    await expect(setCommunityLike("prompt-1", true)).resolves.toEqual({
      liked: true,
      likeCount: 6,
      copyCount: 2,
    });
    expect(apiClient.put).toHaveBeenCalledWith(
      "/community/prompts/prompt-1/like",
      { enabled: true },
    );
  });
});
