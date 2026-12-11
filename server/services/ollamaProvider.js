const DEFAULT_OLLAMA_BASE_URL = "http://localhost:11434";

const createProviderError = (kind) => {
  const error = new Error(kind);
  error.kind = kind;
  return error;
};

const getSafeErrorMessage = (error) => {
  switch (error?.kind) {
    case "timeout":
      return "The Ollama request timed out. Please try again.";
    case "unavailable":
      return "Ollama is unavailable. Check that the local server is running.";
    case "model-not-found":
      return "The selected Ollama model is not installed.";
    case "malformed":
      return "Ollama returned an invalid response.";
    case "request-rejected":
      return "Ollama rejected the request. Check the model and request configuration.";
    default:
      return "Ollama could not complete this request. Please try again later.";
  }
};

const getFailureResult = (error) => ({
  response: "",
  status:
    error?.kind === "unavailable" ||
    error?.kind === "timeout" ||
    error?.kind === "model-not-found"
      ? "unavailable"
      : "failed",
  message: getSafeErrorMessage(error),
});

const getUsage = (data) => {
  const usage = {};
  if (Number.isInteger(data.prompt_eval_count) && data.prompt_eval_count >= 0) {
    usage.inputTokens = data.prompt_eval_count;
  }
  if (Number.isInteger(data.eval_count) && data.eval_count >= 0) {
    usage.outputTokens = data.eval_count;
  }
  if (
    usage.inputTokens !== undefined &&
    usage.outputTokens !== undefined
  ) {
    usage.totalTokens = usage.inputTokens + usage.outputTokens;
  }
  return Object.keys(usage).length ? usage : undefined;
};

const normalizeModel = (model) => {
  if (!model || typeof model.name !== "string" || !model.name.trim()) {
    throw createProviderError("malformed");
  }

  const details = {};
  if (typeof model.details?.family === "string") {
    details.family = model.details.family;
  }
  if (typeof model.details?.parameter_size === "string") {
    details.parameterSize = model.details.parameter_size;
  }
  if (typeof model.details?.quantization_level === "string") {
    details.quantizationLevel = model.details.quantization_level;
  }
  const capabilities = Array.isArray(model.capabilities)
    ? model.capabilities.filter((value) => typeof value === "string")
    : undefined;

  return {
    id: model.name,
    name: model.name,
    ...(Object.keys(details).length ? { details } : {}),
    ...(capabilities?.length ? { capabilities } : {}),
  };
};

const createOllamaProvider = ({
  baseUrl = DEFAULT_OLLAMA_BASE_URL,
  requestTimeoutMs = 30000,
  maxRequestChars = 20000,
  maxOutputTokens = 2048,
  fetchImpl = globalThis.fetch,
}) => {
  const normalizedBaseUrl = baseUrl.replace(/\/+$/, "");

  const requestJson = async (path, body, signal) => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), requestTimeoutMs);
    const abortRequest = () => controller.abort();
    if (signal?.aborted) controller.abort();
    else signal?.addEventListener("abort", abortRequest, { once: true });
    try {
      const response = await fetchImpl(`${normalizedBaseUrl}${path}`, {
        method: body ? "POST" : "GET",
        headers: body ? { "Content-Type": "application/json" } : undefined,
        ...(body ? { body: JSON.stringify(body) } : {}),
        signal: controller.signal,
      });
      if (!response.ok) {
        if (response.status === 404) {
          throw createProviderError(
            path === "/api/generate" ? "model-not-found" : "unavailable",
          );
        }
        if (response.status >= 500) {
          throw createProviderError("unavailable");
        }
        throw createProviderError("request-rejected");
      }
      try {
        return await response.json();
      } catch {
        throw createProviderError("malformed");
      }
    } catch (error) {
      if (error?.kind) throw error;
      if (error?.name === "AbortError" || error?.name === "TimeoutError") {
        throw createProviderError("timeout");
      }
      throw createProviderError("unavailable");
    } finally {
      clearTimeout(timeout);
      signal?.removeEventListener("abort", abortRequest);
    }
  };

  const listModels = async (signal) => {
    const data = await requestJson("/api/tags", undefined, signal);
    if (!data || !Array.isArray(data.models)) {
      throw createProviderError("malformed");
    }
    return data.models.map(normalizeModel);
  };

  return {
    listModels,
    async execute({ prompt, input = "", model, temperature, signal }) {
      if (typeof model !== "string" || !model.trim()) {
        return {
          response: "",
          status: "failed",
          message: "An Ollama model must be selected.",
        };
      }

      const requestInput = input
        ? `${prompt}\n\nAdditional input:\n${input}`
        : prompt;
      if (requestInput.length > maxRequestChars) {
        return {
          response: "",
          status: "failed",
          message: `The combined prompt and input cannot exceed ${maxRequestChars} characters.`,
        };
      }

      try {
        const models = await listModels(signal);
        if (!models.some(({ id }) => id === model)) {
          throw createProviderError("model-not-found");
        }

        const options = { num_predict: maxOutputTokens };
        if (temperature != null) options.temperature = temperature;
        const result = await requestJson(
          "/api/generate",
          {
            model,
            prompt: requestInput,
            stream: false,
            options,
          },
          signal,
        );
        if (
          !result ||
          typeof result.response !== "string" ||
          (result.done !== undefined && result.done !== true)
        ) {
          throw createProviderError("malformed");
        }

        const usage = getUsage(result);
        return {
          response: result.response,
          status: "succeeded",
          ...(usage ? { usage } : {}),
        };
      } catch (error) {
        return getFailureResult(error);
      }
    },
  };
};

module.exports = {
  DEFAULT_OLLAMA_BASE_URL,
  createOllamaProvider,
  getSafeErrorMessage,
};
