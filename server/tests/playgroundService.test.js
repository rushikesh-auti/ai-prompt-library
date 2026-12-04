jest.mock("../models/Prompt", () => ({ findOne: jest.fn() }));
jest.mock("../models/PlaygroundExecution", () => ({ create: jest.fn() }));
jest.mock("../services/providerRegistry", () => ({
  getProviderAdapter: jest.fn(),
}));

const Prompt = require("../models/Prompt");
const PlaygroundExecution = require("../models/PlaygroundExecution");
const { getProviderAdapter } = require("../services/providerRegistry");
const { DEFAULT_GEMINI_MODEL } = require("../services/geminiProvider");
const service = require("../services/playgroundService");

const promptId = "507f1f77bcf86cd799439011";
const ownerId = "507f1f77bcf86cd799439012";
const mockPromptResult = (result) => {
  const query = { select: jest.fn().mockResolvedValue(result) };
  Prompt.findOne.mockReturnValue(query);
  return query;
};
const prompt = {
  _id: promptId,
  title: "Writing prompt",
  content: "Write a {{tone}} introduction for {{topic}}.",
  visibility: "private",
  variables: [
    { name: "tone", required: true, defaultValue: "friendly" },
    { name: "topic", required: true, defaultValue: "" },
  ],
  provider: null,
  model: "",
  temperature: null,
  versionNumber: 3,
};

describe("playground service", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockPromptResult(prompt);
    PlaygroundExecution.create.mockImplementation(async (record) => record);
    getProviderAdapter.mockReturnValue(null);
  });

  test("stores a private execution and reports unavailable providers honestly", async () => {
    const execution = await service.createExecution(
      {
        promptId,
        variableValues: { topic: "a new feature" },
        input: "Mention the customer benefit.",
      },
      ownerId,
    );

    const promptQuery = Prompt.findOne.mock.results[0].value;
    expect(Prompt.findOne).toHaveBeenCalledWith(
      expect.objectContaining({
        _id: promptId,
        isDeleted: { $ne: true },
        $or: expect.arrayContaining([
          { owner: ownerId },
          expect.objectContaining({
            visibility: "public",
            $or: [{ owner: { $type: "objectId" } }, { isSample: true }],
          }),
        ]),
      }),
    );
    expect(promptQuery.select).toHaveBeenCalledWith("+versionNumber");
    expect(PlaygroundExecution.create).toHaveBeenCalledWith(
      expect.objectContaining({
        owner: ownerId,
        sourcePrompt: promptId,
        sourceVersion: 3,
        promptTitle: prompt.title,
        resolvedPrompt: "Write a friendly introduction for a new feature.",
        input: "Mention the customer benefit.",
        status: "unavailable",
        response: "",
        message: "No AI provider adapter is configured.",
      }),
    );
    expect(PlaygroundExecution.create.mock.calls[0][0].owner).toBe(ownerId);
    expect(execution).not.toHaveProperty("owner");
  });

  test("rejects inaccessible prompts before recording execution data", async () => {
    mockPromptResult(null);

    await expect(
      service.createExecution(
        { promptId, variableValues: {}, input: "" },
        ownerId,
      ),
    ).rejects.toMatchObject({ statusCode: 404, message: "Prompt not found" });
    expect(PlaygroundExecution.create).not.toHaveBeenCalled();
  });

  test("validates configured variables and required values before saving", async () => {
    await expect(
      service.createExecution(
        { promptId, variableValues: { topic: " " }, input: "" },
        ownerId,
      ),
    ).rejects.toMatchObject({
      statusCode: 400,
      message: "Required prompt variables are missing",
    });

    await expect(
      service.createExecution(
        {
          promptId,
          variableValues: { topic: "Launch", unexpected: "value" },
          input: "",
        },
        ownerId,
      ),
    ).rejects.toMatchObject({
      statusCode: 400,
      message: "Execution values must match the prompt variables",
    });
    expect(PlaygroundExecution.create).not.toHaveBeenCalled();
  });

  test("rejects resolved prompts that exceed the supported size", async () => {
    mockPromptResult({
      ...prompt,
      content: `${"x".repeat(9985)}{{topic}}`,
      variables: [{ name: "topic", required: true, defaultValue: "" }],
    });

    await expect(
      service.createExecution(
        {
          promptId,
          variableValues: { topic: "y".repeat(1000) },
          input: "",
        },
        ownerId,
      ),
    ).rejects.toMatchObject({
      statusCode: 400,
      message: "Resolved prompt cannot exceed 10,000 characters",
    });
    expect(PlaygroundExecution.create).not.toHaveBeenCalled();
  });

  test("passes resolved prompt and input to a registered provider adapter", async () => {
    const adapter = {
      execute: jest.fn().mockResolvedValue({
        response: "Generated response",
        status: "succeeded",
        usage: { inputTokens: 12, outputTokens: 8, totalTokens: 20 },
      }),
    };
    getProviderAdapter.mockReturnValue(adapter);
    const providerPrompt = {
      ...prompt,
      provider: "google-gemini",
      model: "gemini-3.8-flash",
    };
    mockPromptResult(providerPrompt);

    await service.createExecution(
      {
        promptId,
        variableValues: { topic: "Launch" },
        input: "Use a concise style.",
        provider: "google-gemini",
        model: "gemini-3.8-flash",
      },
      ownerId,
    );

    expect(adapter.execute).toHaveBeenCalledWith({
      prompt: "Write a friendly introduction for Launch.",
      input: "Use a concise style.",
      provider: "google-gemini",
      model: "gemini-3.8-flash",
      temperature: null,
    });
    expect(PlaygroundExecution.create).toHaveBeenCalledWith(
      expect.objectContaining({
        owner: ownerId,
        status: "succeeded",
        response: "Generated response",
        usage: { inputTokens: 12, outputTokens: 8, totalTokens: 20 },
      }),
    );
  });

  test("uses the default supported model when Gemini model metadata is absent", async () => {
    const adapter = {
      execute: jest.fn().mockResolvedValue({
        response: "Generated response",
        status: "succeeded",
      }),
    };
    getProviderAdapter.mockReturnValue(adapter);
    mockPromptResult({ ...prompt, provider: "google-gemini", model: "" });

    await service.createExecution(
      { promptId, variableValues: { topic: "Launch" }, input: "" },
      ownerId,
    );

    expect(adapter.execute).toHaveBeenCalledWith(
      expect.objectContaining({ model: DEFAULT_GEMINI_MODEL }),
    );
    expect(PlaygroundExecution.create).toHaveBeenCalledWith(
      expect.objectContaining({ model: DEFAULT_GEMINI_MODEL }),
    );
  });

  test("rejects unsupported Gemini models before calling the provider", async () => {
    const adapter = { execute: jest.fn() };
    getProviderAdapter.mockReturnValue(adapter);

    await expect(
      service.createExecution(
        {
          promptId,
          variableValues: { topic: "Launch" },
          input: "",
          provider: "google-gemini",
          model: "arbitrary-model",
        },
        ownerId,
      ),
    ).rejects.toMatchObject({
      statusCode: 400,
      message: "The selected Gemini model is not supported",
    });

    expect(adapter.execute).not.toHaveBeenCalled();
    expect(PlaygroundExecution.create).not.toHaveBeenCalled();
  });

  test("persists sanitized provider failures", async () => {
    const adapter = {
      execute: jest.fn().mockResolvedValue({
        response: "",
        status: "failed",
        message: "Gemini rate limit reached. Please try again shortly.",
      }),
    };
    getProviderAdapter.mockReturnValue(adapter);
    mockPromptResult({
      ...prompt,
      provider: "google-gemini",
      model: "gemini-3.8-flash",
    });

    await service.createExecution(
      { promptId, variableValues: { topic: "Launch" }, input: "" },
      ownerId,
    );

    expect(PlaygroundExecution.create).toHaveBeenCalledWith(
      expect.objectContaining({
        owner: ownerId,
        status: "failed",
        response: "",
        message: "Gemini rate limit reached. Please try again shortly.",
      }),
    );
  });
});
