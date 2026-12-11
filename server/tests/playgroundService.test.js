jest.mock("../models/Prompt", () => ({ findOne: jest.fn() }));
jest.mock("../models/PlaygroundExecution", () => ({
  countDocuments: jest.fn(),
  create: jest.fn(),
  find: jest.fn(),
  findOne: jest.fn(),
  findOneAndDelete: jest.fn(),
}));
jest.mock("../services/providerRegistry", () => ({
  getProviderAdapter: jest.fn(),
}));
jest.mock("../services/modelCatalog", () => ({
  validateModelSelections: jest.fn(),
}));

const Prompt = require("../models/Prompt");
const PlaygroundExecution = require("../models/PlaygroundExecution");
const { getProviderAdapter } = require("../services/providerRegistry");
const { validateModelSelections } = require("../services/modelCatalog");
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
    PlaygroundExecution.countDocuments.mockResolvedValue(0);
    PlaygroundExecution.findOneAndDelete.mockResolvedValue({});
    getProviderAdapter.mockReturnValue(null);
    validateModelSelections.mockResolvedValue(true);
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

  test("executes comparison models in parallel with one resolved prompt and preserves partial results", async () => {
    const adapter = {
      execute: jest.fn(({ model }) =>
        model === "llama3.2:latest"
          ? Promise.reject(new Error("sensitive provider detail"))
          : Promise.resolve({
              response: "Generated response",
              status: "succeeded",
              usage: { inputTokens: 4, outputTokens: 3, totalTokens: 7 },
            }),
      ),
    };
    getProviderAdapter.mockReturnValue(adapter);

    const comparison = await service.createComparison(
      {
        promptId,
        variableValues: { topic: "Launch" },
        input: "Use a concise style.",
        models: [
          { provider: "google-gemini", model: "gemini-3.8-flash" },
          { provider: "ollama", model: "llama3.2:latest" },
        ],
      },
      ownerId,
    );

    expect(validateModelSelections).toHaveBeenCalledWith([
      { provider: "google-gemini", model: "gemini-3.8-flash" },
      { provider: "ollama", model: "llama3.2:latest" },
    ]);
    expect(adapter.execute).toHaveBeenCalledTimes(2);
    expect(
      adapter.execute.mock.calls.map(([args]) => [args.prompt, args.input]),
    ).toEqual([
      [
        "Write a friendly introduction for Launch.",
        "Use a concise style.",
      ],
      [
        "Write a friendly introduction for Launch.",
        "Use a concise style.",
      ],
    ]);
    expect(PlaygroundExecution.create).toHaveBeenCalledWith(
      expect.objectContaining({
        recordType: "comparison",
        owner: ownerId,
        provider: null,
        model: "",
        response: "",
        status: "partial",
        results: [
          expect.objectContaining({
            provider: "google-gemini",
            model: "gemini-3.8-flash",
            status: "completed",
            response: "Generated response",
            durationMs: expect.any(Number),
            usage: { inputTokens: 4, outputTokens: 3, totalTokens: 7 },
            completedAt: expect.any(Date),
          }),
          expect.objectContaining({
            provider: "ollama",
            model: "llama3.2:latest",
            status: "failed",
            response: "",
            message:
              "Ollama could not complete this request. Please try again later.",
          }),
        ],
      }),
    );
    expect(comparison).not.toHaveProperty("owner");
  });

  test("rejects comparisons with inaccessible prompts or unavailable model selections", async () => {
    mockPromptResult(null);
    await expect(
      service.createComparison(
        {
          promptId,
          variableValues: {},
          input: "",
          models: [
            { provider: "google-gemini", model: "gemini-3.8-flash" },
            { provider: "ollama", model: "llama3.2" },
          ],
        },
        ownerId,
      ),
    ).rejects.toMatchObject({ statusCode: 404, message: "Prompt not found" });
    expect(PlaygroundExecution.create).not.toHaveBeenCalled();

    mockPromptResult(prompt);
    validateModelSelections.mockResolvedValue(false);
    await expect(
      service.createComparison(
        {
          promptId,
          variableValues: { topic: "Launch" },
          input: "",
          models: [
            { provider: "google-gemini", model: "gemini-3.8-flash" },
            { provider: "ollama", model: "llama3.2" },
          ],
        },
        ownerId,
      ),
    ).rejects.toMatchObject({ statusCode: 400 });
    expect(PlaygroundExecution.create).not.toHaveBeenCalled();
  });

  test("limits comparison concurrency and rejects oversized output without losing other results", async () => {
    let active = 0;
    let maximumActive = 0;
    const adapter = {
      execute: jest.fn(
        ({ model }) =>
          new Promise((resolve) => {
            active += 1;
            maximumActive = Math.max(maximumActive, active);
            setTimeout(() => {
              active -= 1;
              resolve({
                response:
                  model === "gemini-3.8-flash"
                    ? "x".repeat(100001)
                    : "Generated response",
                status: "succeeded",
              });
            }, 5);
          }),
      ),
    };
    getProviderAdapter.mockReturnValue(adapter);

    await service.createComparison(
      {
        promptId,
        variableValues: { topic: "Launch" },
        input: "",
        models: [
          { provider: "google-gemini", model: "gemini-3.8-flash" },
          { provider: "google-gemini", model: "gemini-3.5-flash-lite" },
          { provider: "ollama", model: "llama3.2" },
          { provider: "ollama", model: "mistral" },
        ],
      },
      ownerId,
    );

    expect(maximumActive).toBe(2);
    expect(PlaygroundExecution.create).toHaveBeenCalledWith(
      expect.objectContaining({
        status: "partial",
        results: expect.arrayContaining([
          expect.objectContaining({
            model: "gemini-3.8-flash",
            status: "failed",
            response: "",
            message: "The model response exceeded the 100,000 character limit.",
          }),
          expect.objectContaining({
            model: "gemini-3.5-flash-lite",
            status: "completed",
            response: "Generated response",
          }),
        ]),
      }),
    );
  });

  test("marks a comparison failed when all selected models fail", async () => {
    getProviderAdapter.mockReturnValue({
      execute: jest.fn().mockResolvedValue({
        response: "",
        status: "unavailable",
        message: "The selected Ollama model is not installed.",
      }),
    });

    await service.createComparison(
      {
        promptId,
        variableValues: { topic: "Launch" },
        input: "",
        models: [
          { provider: "ollama", model: "llama3.2" },
          { provider: "ollama", model: "mistral" },
        ],
      },
      ownerId,
    );

    expect(PlaygroundExecution.create).toHaveBeenCalledWith(
      expect.objectContaining({
        status: "failed",
        results: [
          expect.objectContaining({ status: "failed" }),
          expect.objectContaining({ status: "failed" }),
        ],
      }),
    );
  });

  test("lists owner-scoped executions with escaped search and inclusive date bounds", async () => {
    const records = [
      {
        _id: "execution-1",
        sourceVersion: 3,
        promptTitle: "Saved prompt",
        provider: "google-gemini",
        model: "gemini-3.8-flash",
        status: "failed",
        message: "Failed",
        createdAt: new Date("2026-03-10T12:00:00.000Z"),
      },
      {
        _id: "comparison-1",
        recordType: "comparison",
        sourceVersion: 3,
        promptTitle: "Saved prompt",
        status: "partial",
        results: [
          {
            provider: "ollama",
            model: "llama3.2",
            status: "completed",
            durationMs: 125,
            response: "Do not include this response in the list.",
          },
        ],
      },
    ];
    const query = {
      select: jest.fn().mockReturnThis(),
      sort: jest.fn().mockReturnThis(),
      skip: jest.fn().mockReturnThis(),
      limit: jest.fn().mockResolvedValue(records),
    };
    PlaygroundExecution.countDocuments.mockResolvedValue(25);
    PlaygroundExecution.find.mockReturnValue(query);

    const result = await service.listExecutions(ownerId, {
      search: "launch.*",
      provider: "ollama",
      model: "llama3.2",
      status: "failed",
      dateFrom: "2026-03-01",
      dateTo: "2026-03-31",
      page: 2,
      limit: 10,
    });

    const filter = PlaygroundExecution.countDocuments.mock.calls[0][0];
    expect(filter.owner).toBe(ownerId);
    expect(filter.$and).toEqual(
      expect.arrayContaining([
        {
          $or: [
            { provider: "ollama", model: "llama3.2" },
            {
              results: {
                $elemMatch: { provider: "ollama", model: "llama3.2" },
              },
            },
          ],
        },
        {
          $or: [{ status: "failed" }, { "results.status": "failed" }],
        },
      ]),
    );
    expect(filter.createdAt.$gte.toISOString()).toBe(
      "2026-03-01T00:00:00.000Z",
    );
    expect(filter.createdAt.$lt.toISOString()).toBe(
      "2026-04-01T00:00:00.000Z",
    );
    expect(
      filter.$and.find((clause) =>
        clause.$or.some((condition) => condition.promptTitle),
      ).$or[0].promptTitle.source,
    ).toBe("launch\\.\\*");
    expect(query.select).toHaveBeenCalledWith(
      "recordType sourceVersion promptTitle provider model status message results.provider results.model results.status results.durationMs createdAt",
    );
    expect(query.sort).toHaveBeenCalledWith({ createdAt: -1, _id: -1 });
    expect(query.skip).toHaveBeenCalledWith(10);
    expect(query.limit).toHaveBeenCalledWith(10);
    expect(result.executions[1]).toEqual({
      _id: "comparison-1",
      recordType: "comparison",
      sourceVersion: 3,
      promptTitle: "Saved prompt",
      provider: undefined,
      model: undefined,
      status: "partial",
      message: undefined,
      results: [
        {
          provider: "ollama",
          model: "llama3.2",
          status: "completed",
          durationMs: 125,
        },
      ],
      createdAt: undefined,
    });
    expect(result).toMatchObject({
      executions: expect.arrayContaining([
        expect.objectContaining({
          _id: "execution-1",
          recordType: "execution",
        }),
        expect.objectContaining({
          _id: "comparison-1",
          recordType: "comparison",
        }),
      ]),
      total: 25,
      page: 2,
      limit: 10,
      pages: 3,
    });
  });

  test("hides another owner's execution from detail, retry, and delete operations", async () => {
    PlaygroundExecution.findOne.mockResolvedValue(null);
    PlaygroundExecution.findOneAndDelete.mockResolvedValue(null);
    const otherOwnerId = "507f1f77bcf86cd799439099";

    await expect(
      service.getExecution(promptId, otherOwnerId),
    ).rejects.toMatchObject({ statusCode: 404, message: "Execution not found" });
    await expect(
      service.retryExecution(promptId, otherOwnerId),
    ).rejects.toMatchObject({ statusCode: 404, message: "Execution not found" });
    await expect(
      service.deleteExecution(promptId, otherOwnerId),
    ).rejects.toMatchObject({ statusCode: 404, message: "Execution not found" });

    expect(PlaygroundExecution.findOne).toHaveBeenNthCalledWith(1, {
      _id: promptId,
      owner: otherOwnerId,
    });
    expect(PlaygroundExecution.findOneAndDelete).toHaveBeenCalledWith({
      _id: promptId,
      owner: otherOwnerId,
    });
    expect(PlaygroundExecution.create).not.toHaveBeenCalled();
  });

  test("returns full comparison results only for the owning user", async () => {
    const results = [
      {
        provider: "google-gemini",
        model: "gemini-3.8-flash",
        status: "completed",
        response: "Gemini response",
      },
      {
        provider: "ollama",
        model: "llama3.2",
        status: "failed",
        response: "",
      },
    ];
    PlaygroundExecution.findOne.mockResolvedValue({
      _id: promptId,
      owner: ownerId,
      recordType: "comparison",
      variableValues: new Map([["topic", "Launch"]]),
      results,
    });

    const detail = await service.getExecution(promptId, ownerId);

    expect(PlaygroundExecution.findOne).toHaveBeenCalledWith({
      _id: promptId,
      owner: ownerId,
    });
    expect(detail.recordType).toBe("comparison");
    expect(detail.results).toEqual(results);
    expect(detail.variableValues).toEqual({ topic: "Launch" });
    expect(detail).not.toHaveProperty("owner");
  });

  test("retries the saved prompt snapshot and creates a new owner-scoped record", async () => {
    const previous = {
      _id: promptId,
      sourcePrompt: "507f1f77bcf86cd799439015",
      sourceVersion: 4,
      promptTitle: "Saved title",
      resolvedPrompt: "Saved resolved prompt",
      variableValues: { topic: "Saved topic" },
      input: "Saved input",
      provider: "google-gemini",
      model: "gemini-3.8-flash",
      temperature: 0.4,
    };
    const adapter = {
      execute: jest.fn().mockResolvedValue({
        response: "Retried response",
        status: "succeeded",
        usage: { totalTokens: 7 },
      }),
    };
    PlaygroundExecution.findOne.mockResolvedValue(previous);
    getProviderAdapter.mockReturnValue(adapter);

    const execution = await service.retryExecution(promptId, ownerId);

    expect(PlaygroundExecution.findOne).toHaveBeenCalledWith({
      _id: promptId,
      owner: ownerId,
    });
    expect(adapter.execute).toHaveBeenCalledWith({
      prompt: previous.resolvedPrompt,
      input: previous.input,
      provider: previous.provider,
      model: previous.model,
      temperature: previous.temperature,
    });
    expect(PlaygroundExecution.create).toHaveBeenCalledWith(
      expect.objectContaining({
        owner: ownerId,
        sourcePrompt: previous.sourcePrompt,
        sourceVersion: previous.sourceVersion,
        promptTitle: previous.promptTitle,
        resolvedPrompt: previous.resolvedPrompt,
        variableValues: previous.variableValues,
        input: previous.input,
        provider: previous.provider,
        model: previous.model,
        temperature: previous.temperature,
        response: "Retried response",
        status: "succeeded",
        usage: { totalTokens: 7 },
      }),
    );
    expect(execution).not.toHaveProperty("owner");
    expect(Prompt.findOne).not.toHaveBeenCalled();
  });

  test("retries comparisons only after rechecking prompt access and model availability", async () => {
    const previous = {
      recordType: "comparison",
      sourcePrompt: promptId,
      sourceVersion: 3,
      promptTitle: prompt.title,
      resolvedPrompt: "Saved prompt",
      variableValues: { topic: "Launch" },
      input: "Saved input",
      temperature: null,
      results: [
        { provider: "google-gemini", model: "gemini-3.8-flash" },
        { provider: "ollama", model: "llama3.2" },
      ],
    };
    PlaygroundExecution.findOne.mockResolvedValue(previous);
    const adapter = {
      execute: jest.fn().mockResolvedValue({
        response: "Retried",
        status: "succeeded",
      }),
    };
    getProviderAdapter.mockReturnValue(adapter);
    mockPromptResult(prompt);

    const retried = await service.retryExecution(promptId, ownerId);

    expect(Prompt.findOne).toHaveBeenCalledWith(
      expect.objectContaining({
        _id: promptId,
        isDeleted: { $ne: true },
      }),
    );
    expect(validateModelSelections).toHaveBeenCalledWith([
      { provider: "google-gemini", model: "gemini-3.8-flash" },
      { provider: "ollama", model: "llama3.2" },
    ]);
    expect(PlaygroundExecution.create).toHaveBeenCalledWith(
      expect.objectContaining({
        recordType: "comparison",
        sourcePrompt: promptId,
        results: expect.arrayContaining([
          expect.objectContaining({ status: "completed", response: "Retried" }),
        ]),
      }),
    );
    expect(retried).not.toHaveProperty("owner");
  });
});
