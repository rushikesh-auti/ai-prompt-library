const { createGeminiProvider } = require("./geminiProvider");
const {
  registerProviderAdapter,
  getProviderAdapter,
} = require("./providerRegistry");

const configureProviders = (config) => {
  if (!config.GEMINI_API_KEY || getProviderAdapter("google-gemini")) return;

  registerProviderAdapter(
    "google-gemini",
    createGeminiProvider({
      apiKey: config.GEMINI_API_KEY,
      requestTimeoutMs: config.GEMINI_REQUEST_TIMEOUT_MS,
      maxRequestChars: config.GEMINI_MAX_REQUEST_CHARS,
      maxOutputTokens: config.GEMINI_MAX_OUTPUT_TOKENS,
    }),
  );
};

module.exports = { configureProviders };
