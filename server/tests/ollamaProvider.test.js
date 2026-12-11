const {
  createOllamaProvider,
  getSafeErrorMessage,
} = require("../services/ollamaProvider");

const jsonResponse = (data, options = {}) => ({
  ok: options.ok ?? true,
  status: options.status ?? 200,
  json: jest.fn().mockResolvedValue(data),
});

describe("Ollama provider adapter", () => {
  test("lists installed models with supported metadata only", async () => {
    const fetchImpl = jest.fn().mockResolvedValue(
      jsonResponse({
        models: [
          {
            name: "llama3.2:latest",
            details: {
              family: "llama",
              parameter_size: "3B",
              quantization_level: "Q4_K_M",
              privateValue: "ignored",
            },
          },
        ],
      }),
    );
    const adapter = createOllamaProvider({ fetchImpl });

    await expect(adapter.listModels()).resolves.toEqual([
      {
        id: "llama3.2:latest",
        name: "llama3.2:latest",
        details: {
          family: "llama",
          parameterSize: "3B",
          quantizationLevel: "Q4_K_M",
        },
      },
    ]);
    expect(fetchImpl).toHaveBeenCalledWith(
      "http://localhost:11434/api/tags",
      expect.objectContaining({ method: "GET" }),
    );
  });

  test("executes only an installed model and returns provider usage", async () => {
    const fetchImpl = jest
      .fn()
      .mockResolvedValueOnce(jsonResponse({ models: [{ name: "llama3.2" }] }))
      .mockResolvedValueOnce(
        jsonResponse({
          response: "Generated text",
          done: true,
          prompt_eval_count: 12,
          eval_count: 8,
        }),
      );
    const adapter = createOllamaProvider({
      baseUrl: "http://localhost:11434/",
      requestTimeoutMs: 1000,
      maxRequestChars: 1000,
      maxOutputTokens: 500,
      fetchImpl,
    });

    await expect(
      adapter.execute({
        prompt: "Write a summary.",
        input: "Use three bullets.",
        model: "llama3.2",
        temperature: 0.3,
      }),
    ).resolves.toEqual({
      response: "Generated text",
      status: "succeeded",
      usage: { inputTokens: 12, outputTokens: 8, totalTokens: 20 },
    });
    expect(fetchImpl).toHaveBeenNthCalledWith(
      2,
      "http://localhost:11434/api/generate",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({
          model: "llama3.2",
          prompt: "Write a summary.\n\nAdditional input:\nUse three bullets.",
          stream: false,
          options: { num_predict: 500, temperature: 0.3 },
        }),
      }),
    );
  });

  test("does not execute a model that is not installed", async () => {
    const fetchImpl = jest
      .fn()
      .mockResolvedValue(jsonResponse({ models: [{ name: "llama3.2" }] }));
    const adapter = createOllamaProvider({ fetchImpl });

    await expect(
      adapter.execute({ prompt: "Hi", model: "missing-model" }),
    ).resolves.toEqual({
      response: "",
      status: "unavailable",
      message: "The selected Ollama model is not installed.",
    });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  test("returns safe unavailable errors for timeout and connection failures", async () => {
    const adapter = createOllamaProvider({
      fetchImpl: jest.fn().mockRejectedValue({ name: "AbortError" }),
    });

    await expect(adapter.listModels()).rejects.toMatchObject({
      kind: "timeout",
    });
    await expect(
      adapter.execute({ prompt: "Hi", model: "llama3.2" }),
    ).resolves.toMatchObject({
      status: "unavailable",
      message: "The Ollama request timed out. Please try again.",
    });
    expect(getSafeErrorMessage({ kind: "unavailable" })).toBe(
      "Ollama is unavailable. Check that the local server is running.",
    );
  });

    test("aborts in-flight requests when the comparison deadline signal fires", async () => {
      const fetchImpl = jest.fn(
        (_url, { signal }) =>
          new Promise((_resolve, reject) => {
            signal.addEventListener(
              "abort",
              () => reject({ name: "AbortError" }),
              { once: true },
            );
          }),
      );
      const adapter = createOllamaProvider({ fetchImpl });
      const controller = new AbortController();
      const execution = adapter.execute({
        prompt: "Hi",
        model: "llama3.2",
        signal: controller.signal,
      });

      controller.abort();

      await expect(execution).resolves.toMatchObject({
        status: "unavailable",
        message: "The Ollama request timed out. Please try again.",
      });
      expect(fetchImpl).toHaveBeenCalledTimes(1);
    });

  test("handles malformed model listings and generation payloads", async () => {
    const malformedListing = createOllamaProvider({
      fetchImpl: jest.fn().mockResolvedValue(jsonResponse({ models: {} })),
    });
    await expect(malformedListing.listModels()).rejects.toMatchObject({
      kind: "malformed",
    });

    const malformedGeneration = createOllamaProvider({
      fetchImpl: jest
        .fn()
        .mockResolvedValueOnce(jsonResponse({ models: [{ name: "llama3.2" }] }))
        .mockResolvedValueOnce(jsonResponse({ done: true })),
    });
    await expect(
      malformedGeneration.execute({ prompt: "Hi", model: "llama3.2" }),
    ).resolves.toEqual({
      response: "",
      status: "failed",
      message: "Ollama returned an invalid response.",
    });
  });

  test("does not return raw errors for rejected requests or oversized inputs", async () => {
    const rejected = createOllamaProvider({
      fetchImpl: jest
        .fn()
        .mockResolvedValue(jsonResponse({}, { ok: false, status: 400 })),
    });
    await expect(rejected.listModels()).rejects.toMatchObject({
      kind: "request-rejected",
    });

    const limited = createOllamaProvider({
      maxRequestChars: 2,
      fetchImpl: jest.fn(),
    });
    await expect(
      limited.execute({ prompt: "Too long", model: "llama3.2" }),
    ).resolves.toMatchObject({
      status: "failed",
      message: "The combined prompt and input cannot exceed 2 characters.",
    });
  });
});
