jest.mock("../models/Prompt", () => ({
  findOne: jest.fn(),
  updateOne: jest.fn(),
  findById: jest.fn(),
}));
jest.mock("../models/PromptComment", () => ({
  countDocuments: jest.fn(),
  find: jest.fn(),
  create: jest.fn(),
  findOneAndUpdate: jest.fn(),
  findOneAndDelete: jest.fn(),
}));
jest.mock("../models/PromptReport", () => ({
  exists: jest.fn(),
  create: jest.fn(),
}));
jest.mock("../models/PromptCommunityInteraction", () => ({
  findOne: jest.fn(),
  updateOne: jest.fn(),
  aggregate: jest.fn(),
}));
jest.mock("../models/User", () => ({
  findById: jest.fn(),
  collection: { name: "users" },
}));
jest.mock("../services/promptService", () => ({
  create: jest.fn(),
}));

const Prompt = require("../models/Prompt");
const PromptCommunityInteraction = require("../models/PromptCommunityInteraction");
const PromptReport = require("../models/PromptReport");
const User = require("../models/User");
const promptService = require("../services/promptService");
const service = require("../services/communityService");

const promptId = "507f1f77bcf86cd799439011";
const userId = "507f1f77bcf86cd799439012";
const prompt = { _id: promptId, owner: "507f1f77bcf86cd799439013" };
const publicPromptQuery = (result = prompt) => ({
  select: jest.fn().mockReturnThis(),
  populate: jest.fn().mockResolvedValue(result),
});

describe("community service", () => {
  beforeEach(() => jest.clearAllMocks());

  test("rejects interactions when a prompt is not public", async () => {
    Prompt.findOne.mockReturnValue(publicPromptQuery(null));
    await expect(service.setLike(promptId, userId, true)).rejects.toMatchObject({
      statusCode: 404,
      message: "Prompt not found",
    });
    expect(PromptCommunityInteraction.updateOne).not.toHaveBeenCalled();
  });

  test("increments the like count only when the user's state changes", async () => {
    Prompt.findOne.mockReturnValue(publicPromptQuery());
    PromptCommunityInteraction.updateOne.mockResolvedValue({
      modifiedCount: 1,
      upsertedCount: 0,
    });
    PromptCommunityInteraction.findOne.mockReturnValue({
      select: jest.fn().mockResolvedValue({ liked: true, bookmarked: false, rating: null }),
    });
    Prompt.findById.mockReturnValue({
      select: jest.fn().mockResolvedValue({ likeCount: 1, copyCount: 0 }),
    });

    await expect(service.setLike(promptId, userId, true)).resolves.toMatchObject({
      liked: true,
      likeCount: 1,
    });
    expect(Prompt.updateOne).toHaveBeenCalledWith(
      { _id: promptId },
      { $inc: { likeCount: 1 } },
    );

    Prompt.updateOne.mockClear();
    PromptCommunityInteraction.updateOne.mockRejectedValueOnce({ code: 11000 });
    await service.setLike(promptId, userId, true);
    expect(Prompt.updateOne).not.toHaveBeenCalled();
  });

  test("prevents duplicate active reports", async () => {
    Prompt.findOne.mockReturnValue(publicPromptQuery());
    PromptReport.exists.mockResolvedValue(true);
    await expect(
      service.createReport(promptId, userId, { reason: "spam", details: "" }),
    ).rejects.toMatchObject({ statusCode: 409 });
    expect(PromptReport.create).not.toHaveBeenCalled();
  });

  test("copies a public prompt into a private, attributed owner record", async () => {
    const source = {
      ...prompt,
      title: "Shared prompt",
      content: "Use this prompt to draft a helpful response.",
      category: "Content Writing",
      owner: { _id: prompt.owner, name: "Original creator" },
    };
    Prompt.findOne.mockReturnValue(publicPromptQuery(source));
    User.findById.mockReturnValue({
      select: jest.fn().mockResolvedValue({ name: "Original creator" }),
    });
    promptService.create.mockResolvedValue({ _id: "copied-prompt" });
    Prompt.updateOne.mockResolvedValue({});

    await service.createCopy(promptId, userId);

    expect(promptService.create).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "Shared prompt",
        visibility: "private",
        copiedFrom: promptId,
        copiedFromCreatorName: "Original creator",
      }),
      userId,
    );
    expect(Prompt.updateOne).toHaveBeenCalledWith(
      { _id: promptId },
      { $inc: { copyCount: 1 } },
    );
  });
});
