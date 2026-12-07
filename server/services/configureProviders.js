const { createGeminiProvider } = require("./geminiProvider");
const { createOllamaProvider } = require("./ollamaProvider");
const {
  registerProviderAdapter,
  getProviderAdapter,
} = require("./providerRegistry");

const configureProviders = (config) => {
  if (config.GEMINI_API_KEY && !getProviderAdapter("google-gemini")) {
    registerProviderAdapter(
      "google-gemini",
      createGeminiProvider({
        apiKey: config.GEMINI_API_KEY,
        requestTimeoutMs: config.GEMINI_REQUEST_TIMEOUT_MS,
        maxRequestChars: config.GEMINI_MAX_REQUEST_CHARS,
        maxOutputTokens: config.GEMINI_MAX_OUTPUT_TOKENS,
      }),
    );
  }

  if (!getProviderAdapter("ollama")) {
    registerProviderAdapter(
      "ollama",
      createOllamaProvider({
        baseUrl: config.OLLAMA_BASE_URL || "http://localhost:11434",
        requestTimeoutMs: config.OLLAMA_REQUEST_TIMEOUT_MS || 30000,
        maxRequestChars: config.OLLAMA_MAX_REQUEST_CHARS || 20000,
        maxOutputTokens: config.OLLAMA_MAX_OUTPUT_TOKENS || 2048,
      }),
    );
  }
};

module.exports = { configureProviders };
