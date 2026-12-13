const {
  DEFAULT_GEMINI_MODEL,
  createGeminiProvider,
} = require("../services/geminiProvider");

const createProvider = (create = jest.fn()) => {
  const client = { interactions: { create } };
  const GeminiClient = jest.fn(function () {
    return client;
  });
  const adapter = createGeminiProvider({
    apiKey: "test-key",
    requestTimeoutMs: 12000,
    maxRequestChars: 20000,
    maxOutputTokens: 1200,
    GeminiClient,
  });
  return { adapter, client, GeminiClient };
};

describe("Gemini provider adapter", () => {
  test("executes a stateless Interactions API request and returns actual text and usage", async () => {
    const create = jest.fn().mockResolvedValue({
      output_text: "Generated text",
      usage: {
        total_input_tokens: 18,
        total_output_tokens: 7,
        total_tokens: 25,
      },
    });
    const { adapter, client, GeminiClient } = createProvider(create);

    await expect(
      adapter.execute({
        prompt: "Write a summary.",
        input: "Use three bullets.",
        model: DEFAULT_GEMINI_MODEL,
      }),
    ).resolves.toEqual({
      response: "Generated text",
      status: "succeeded",
      usage: { inputTokens: 18, outputTokens: 7, totalTokens: 25 },
    });
    expect(GeminiClient).toHaveBeenCalledWith({
      apiKey: "test-key",
      httpOptions: { timeout: 12000 },
    });
    expect(client.interactions.create).toHaveBeenCalledWith({
      model: DEFAULT_GEMINI_MODEL,
      input: "Write a summary.\n\nAdditional input:\nUse three bullets.",
      store: false,
      generation_config: { max_output_tokens: 1200 },
    });
  });

  test("omits unavailable usage and rejects unsupported models without a request", async () => {
    const create = jest
      .fn()
      .mockResolvedValue({ output_text: "Generated text" });
    const { adapter } = createProvider(create);

    await expect(
      adapter.execute({
        prompt: "Write a summary.",
        model: DEFAULT_GEMINI_MODEL,
      }),
    ).resolves.toEqual({ response: "Generated text", status: "succeeded" });
    await expect(
      adapter.execute({
        prompt: "Write a summary.",
        model: "client-selected-arbitrary-model",
      }),
    ).resolves.toMatchObject({
      status: "failed",
      message: "The selected Gemini model is not supported.",
    });
    expect(create).toHaveBeenCalledTimes(1);
  });

  test("passes temperature only for the supported Gemini model", async () => {
    const create = jest
      .fn()
      .mockResolvedValue({ output_text: "Generated text" });
    const { adapter } = createProvider(create);

    await adapter.execute({
      prompt: "Write a summary.",
      model: "gemini-3.5-flash-lite",
      temperature: 0.4,
    });

    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        generation_config: { max_output_tokens: 1200, temperature: 0.4 },
      }),
    );
  });

  test("forwards comparison cancellation and reports an aborted request as a timeout", async () => {
    const create = jest.fn(
      (_request, options) =>
        new Promise((_resolve, reject) => {
          const { signal } = options.fetch_options;
          const rejectOnAbort = () => reject({ name: "AbortError" });
          if (signal.aborted) {
            rejectOnAbort();
          } else {
            signal.addEventListener("abort", rejectOnAbort, { once: true });
          }
        }),
    );
    const { adapter } = createProvider(create);
    const controller = new AbortController();

    const execution = adapter.execute({
      prompt: "Write a summary.",
      model: DEFAULT_GEMINI_MODEL,
      signal: controller.signal,
    });
    controller.abort();

    await expect(execution).resolves.toEqual({
      response: "",
      status: "failed",
      message: "The Gemini request timed out. Please try again.",
    });
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({ model: DEFAULT_GEMINI_MODEL }),
      { fetch_options: { signal: controller.signal } },
    );
  });

  test("rejects requests over the configured size before calling Gemini", async () => {
    const create = jest.fn();
    const { adapter } = createProvider(create);

    await expect(
      adapter.execute({
        prompt: "x".repeat(20001),
        model: DEFAULT_GEMINI_MODEL,
      }),
    ).resolves.toMatchObject({
      status: "failed",
      message: "The combined prompt and input cannot exceed 20000 characters.",
    });
    expect(create).not.toHaveBeenCalled();
  });

  test.each([
    [
      { name: "TimeoutError" },
      "The Gemini request timed out. Please try again.",
    ],
    [
      { name: "APIConnectionError" },
      "Could not connect to the Gemini API. Check network connectivity and try again.",
    ],
    [{ status: 429 }, "Gemini rate limit reached. Please try again shortly."],
    [
      { status: 429, message: "RESOURCE_EXHAUSTED: quota exceeded" },
      "Gemini API quota is unavailable. Check your billing and usage limits.",
    ],
    [
      { status: 400, message: "API key not valid" },
      "Gemini credentials are invalid. Check the server configuration.",
    ],
    [
      { status: 403 },
      "Gemini credentials do not have permission to use this model.",
    ],
    [
      { status: 504 },
      "Gemini is temporarily unavailable. Please try again later.",
    ],
  ])("converts provider errors to safe messages", async (error, message) => {
    const create = jest.fn().mockRejectedValue(error);
    const { adapter } = createProvider(create);

    await expect(
      adapter.execute({
        prompt: "Write a summary.",
        model: DEFAULT_GEMINI_MODEL,
      }),
    ).resolves.toEqual({ response: "", status: "failed", message });
  });

  test("does not fabricate text when the API has no output text", async () => {
    const create = jest
      .fn()
      .mockResolvedValue({ usage: { total_input_tokens: 4 } });
    const { adapter } = createProvider(create);

    await expect(
      adapter.execute({
        prompt: "Write a summary.",
        model: DEFAULT_GEMINI_MODEL,
      }),
    ).resolves.toEqual({
      response: "",
      status: "failed",
      message: "Gemini did not return generated text.",
    });
  });
});
