const { GEMINI_MODELS } = require("./geminiProvider");
const { getSafeErrorMessage } = require("./ollamaProvider");
const {
  getProviderAdapter,
  getRegisteredProviderIds,
} = require("./providerRegistry");

const GEMINI_MODEL_NAMES = Object.freeze({
  "gemini-3.5-flash-lite": "Gemini 3.5 Flash-Lite",
  "gemini-3.8-flash": "Gemini 3.8 Flash",
  "gemini-4-hydrogen": "Gemini 4 Hydrogen",
});

const getUnavailableProvider = (id, name, message) => ({
  id,
  name,
  available: false,
  message,
  models: [],
});

const getGeminiProviderCatalog = (adapter) => {
  if (!adapter) {
    return getUnavailableProvider(
      "google-gemini",
      "Google Gemini",
      "Google Gemini is not configured on this server.",
    );
  }

  return {
    id: "google-gemini",
    name: "Google Gemini",
    available: true,
    models: GEMINI_MODELS.map((id) => ({
      id,
      name: GEMINI_MODEL_NAMES[id] || id,
      available: true,
      capabilities: ["text-generation"],
    })),
  };
};

const getOllamaProviderCatalog = async (adapter) => {
  if (!adapter || typeof adapter.listModels !== "function") {
    return getUnavailableProvider(
      "ollama",
      "Ollama",
      "Ollama is not configured on this server.",
    );
  }

  try {
    const models = await adapter.listModels();
    return {
      id: "ollama",
      name: "Ollama",
      available: true,
      models: models.map((model) => ({
        id: model.id,
        name: model.name,
        available: true,
        ...(model.details ? { details: model.details } : {}),
        ...(model.capabilities ? { capabilities: model.capabilities } : {}),
      })),
    };
  } catch (error) {
    return getUnavailableProvider(
      "ollama",
      "Ollama",
      getSafeErrorMessage(error),
    );
  }
};

const getModelCatalog = async () => {
  const registeredProviders = new Set(getRegisteredProviderIds());
  const getRegisteredAdapter = (provider) =>
    registeredProviders.has(provider) ? getProviderAdapter(provider) : null;

  return {
    providers: [
      getGeminiProviderCatalog(getRegisteredAdapter("google-gemini")),
      await getOllamaProviderCatalog(getRegisteredAdapter("ollama")),
    ],
  };
};

module.exports = {
  GEMINI_MODEL_NAMES,
  getModelCatalog,
};
