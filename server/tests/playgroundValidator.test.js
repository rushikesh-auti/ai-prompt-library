const {
  comparisonSchema,
  emptyExecutionRequestSchema,
  executionQuerySchema,
} = require("../validators/playgroundValidator");

describe("playground comparison validator", () => {
  const validRequest = {
    promptId: "507f1f77bcf86cd799439011",
    variableValues: { topic: "Launch" },
    input: "Keep it concise",
    models: [
      { provider: "google-gemini", model: "gemini-3.8-flash" },
      { provider: "ollama", model: "llama3.2:latest" },
    ],
  };

  test("normalizes valid requests and applies existing prompt input defaults", () => {
    expect(comparisonSchema.parse({ ...validRequest, models: [
      { provider: "google-gemini", model: "gemini-3.8-flash" },
      { provider: "ollama", model: " llama3.2:latest " },
    ] })).toEqual({
      ...validRequest,
      models: [
        { provider: "google-gemini", model: "gemini-3.8-flash" },
        { provider: "ollama", model: "llama3.2:latest" },
      ],
    });
    expect(
      comparisonSchema.parse({
        ...validRequest,
        variableValues: undefined,
        input: undefined,
      }),
    ).toMatchObject({ variableValues: {}, input: "" });
  });

  test("rejects invalid counts, duplicates, unknown providers, URLs, and configuration", () => {
    const invalidRequests = [
      { ...validRequest, models: [validRequest.models[0]] },
      {
        ...validRequest,
        models: [...validRequest.models, ...validRequest.models.slice(0, 3)],
      },
      {
        ...validRequest,
        models: [
          validRequest.models[0],
          validRequest.models[0],
        ],
      },
      {
        ...validRequest,
        models: [
          { provider: "openai", model: "gpt-x" },
          validRequest.models[1],
        ],
      },
      {
        ...validRequest,
        models: [
          { provider: "ollama", model: "http://localhost:11434" },
          validRequest.models[0],
        ],
      },
      { ...validRequest, ollamaBaseUrl: "http://example.test" },
      { ...validRequest, promptId: "invalid" },
    ];

    for (const request of invalidRequests) {
      expect(comparisonSchema.safeParse(request).success).toBe(false);
    }
  });
});

describe("playground execution query validator", () => {
  test("normalizes filters and applies paginated defaults", () => {
    expect(
      executionQuerySchema.parse({
        search: "  launch ",
        provider: "google-gemini",
        model: " gemini-3.8-flash ",
        status: "succeeded",
        dateFrom: "2026-03-01",
        dateTo: "2026-03-31",
        page: "2",
        limit: "25",
      }),
    ).toEqual({
      search: "launch",
      provider: "google-gemini",
      model: "gemini-3.8-flash",
      status: "succeeded",
      dateFrom: "2026-03-01",
      dateTo: "2026-03-31",
      page: 2,
      limit: 25,
    });
    expect(executionQuerySchema.parse({})).toEqual({
      page: 1,
      limit: 20,
    });
  });

  test("rejects unsupported filters, invalid dates, and out-of-range pagination", () => {
    for (const query of [
      { provider: "unknown" },
      { status: "running" },
      { status: "pending" },
      { dateFrom: "2026-02-30" },
      { dateFrom: "2026-03-02", dateTo: "2026-03-01" },
      { page: "0" },
      { limit: "101" },
      { owner: "507f1f77bcf86cd799439012" },
    ]) {
      expect(executionQuerySchema.safeParse(query).success).toBe(false);
    }
  });

  test("accepts comparison aggregate statuses and Ollama filters", () => {
    expect(
      executionQuerySchema.parse({
        provider: "ollama",
        status: "partial",
      }),
    ).toMatchObject({ provider: "ollama", status: "partial" });
  });

  test("accepts empty retry/delete bodies and rejects unexpected fields", () => {
    expect(emptyExecutionRequestSchema.parse(undefined)).toEqual({});
    expect(emptyExecutionRequestSchema.safeParse({}).success).toBe(true);
    expect(
      emptyExecutionRequestSchema.safeParse({
        owner: "507f1f77bcf86cd799439012",
      }).success,
    ).toBe(false);
  });
});
