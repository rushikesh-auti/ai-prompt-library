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

const getOllamaProviderCatalog = async (adapter, signal) => {
  if (!adapter || typeof adapter.listModels !== "function") {
    return getUnavailableProvider(
      "ollama",
      "Ollama",
      "Ollama is not configured on this server.",
    );
  }

  try {
    const models = await adapter.listModels(signal);
    return {
      id: "ollama",
      name: "Ollama",
      available: true,
      ...(models.length === 0
        ? { message: "Ollama is running, but no local models are installed." }
        : {}),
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

const getModelCatalog = async (providerIds, { signal } = {}) => {
  const registeredProviders = new Set(getRegisteredProviderIds());
  const getRegisteredAdapter = (provider) =>
    registeredProviders.has(provider) ? getProviderAdapter(provider) : null;

  const shouldInclude = (provider) =>
    !providerIds || providerIds.includes(provider);
  const providers = [];
  if (shouldInclude("google-gemini")) {
    providers.push(
      getGeminiProviderCatalog(getRegisteredAdapter("google-gemini")),
    );
  }
  if (shouldInclude("ollama")) {
    providers.push(
      await getOllamaProviderCatalog(getRegisteredAdapter("ollama"), signal),
    );
  }
  return { providers };
};

const validateModelSelections = async (selections) => {
  const registeredProviders = new Set(getRegisteredProviderIds());
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 4000);

  try {
    const catalog = await getModelCatalog(
      [...new Set(selections.map(({ provider }) => provider))],
      { signal: controller.signal },
    );
    if (controller.signal.aborted) return false;

    return selections.every(({ provider: providerId, model: modelId }) => {
      if (
        !registeredProviders.has(providerId) ||
        !getProviderAdapter(providerId)
      ) {
        return false;
      }

      const provider = catalog.providers.find(({ id }) => id === providerId);
      return Boolean(
        provider?.available &&
          provider.models.some(
            ({ id, available }) => id === modelId && available,
          ),
      );
    });
  } finally {
    clearTimeout(timeout);
  }
};

module.exports = {
  GEMINI_MODEL_NAMES,
  getModelCatalog,
  validateModelSelections,
};
