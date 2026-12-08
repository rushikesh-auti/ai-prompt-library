jest.mock("../services/geminiProvider", () => ({
  createGeminiProvider: jest.fn(() => ({ execute: jest.fn() })),
}));
jest.mock("../services/ollamaProvider", () => ({
  createOllamaProvider: jest.fn(() => ({
    execute: jest.fn(),
    listModels: jest.fn(),
  })),
}));

const { createGeminiProvider } = require("../services/geminiProvider");
const { createOllamaProvider } = require("../services/ollamaProvider");
const { getProviderAdapter } = require("../services/providerRegistry");
const { configureProviders } = require("../services/configureProviders");

describe("provider configuration", () => {
  test("leaves Gemini unavailable and configures local Ollama defaults", () => {
    configureProviders({});

    expect(getProviderAdapter("google-gemini")).toBeUndefined();
    expect(createGeminiProvider).not.toHaveBeenCalled();
    expect(createOllamaProvider).toHaveBeenCalledWith({
      baseUrl: "http://localhost:11434",
      requestTimeoutMs: 30000,
      maxRequestChars: 20000,
      maxOutputTokens: 2048,
    });
    expect(getProviderAdapter("ollama")).toEqual({
      execute: expect.any(Function),
      listModels: expect.any(Function),
    });
  });

  test("registers Gemini with server-side limits when a key is configured", () => {
    const config = {
      GEMINI_API_KEY: "server-only-test-key",
      GEMINI_REQUEST_TIMEOUT_MS: 15000,
      GEMINI_MAX_REQUEST_CHARS: 18000,
      GEMINI_MAX_OUTPUT_TOKENS: 1500,
    };

    configureProviders(config);

    expect(createGeminiProvider).toHaveBeenCalledWith({
      apiKey: config.GEMINI_API_KEY,
      requestTimeoutMs: config.GEMINI_REQUEST_TIMEOUT_MS,
      maxRequestChars: config.GEMINI_MAX_REQUEST_CHARS,
      maxOutputTokens: config.GEMINI_MAX_OUTPUT_TOKENS,
    });
    expect(getProviderAdapter("google-gemini")).toEqual({
      execute: expect.any(Function),
    });
  });
});
