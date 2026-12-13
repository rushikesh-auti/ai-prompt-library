const { GoogleGenAI } = require("@google/genai");

const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";
const GEMINI_MODELS = Object.freeze([
  DEFAULT_GEMINI_MODEL,
  "gemini-3.8-flash",
  "gemini-4-hydrogen",
]);

const getSafeErrorMessage = (error) => {
  const status = Number(error?.status ?? error?.statusCode);
  const code = String(error?.code || "").toLowerCase();
  const detail = String(error?.message || "").toLowerCase();

  if (
    error?.name === "TimeoutError" ||
    error?.name === "AbortError" ||
    status === 408 ||
    ["etimedout", "econnaborted"].includes(code)
  ) {
    return "The Gemini request timed out. Please try again.";
  }
  if (error?.name === "APIConnectionError") {
    return "Could not connect to the Gemini API. Check network connectivity and try again.";
  }
  if (
    (status === 429 || code === "resource_exhausted") &&
    /quota|billing|resource_exhausted/.test(`${code} ${detail}`)
  ) {
    return "Gemini API quota is unavailable. Check your billing and usage limits.";
  }
  if (status === 429) {
    return "Gemini rate limit reached. Please try again shortly.";
  }
  if (
    status === 401 ||
    (status === 400 && /api.?key|credential/.test(detail))
  ) {
    return "Gemini credentials are invalid. Check the server configuration.";
  }
  if (status === 403) {
    return "Gemini credentials do not have permission to use this model.";
  }
  if (status >= 500) {
    return "Gemini is temporarily unavailable. Please try again later.";
  }
  return "Gemini could not complete this request. Please try again later.";
};

const getUsage = (usage) => {
  if (!usage) return undefined;
  const result = {};
  if (Number.isInteger(usage.total_input_tokens))
    result.inputTokens = usage.total_input_tokens;
  if (Number.isInteger(usage.total_output_tokens))
    result.outputTokens = usage.total_output_tokens;
  if (Number.isInteger(usage.total_tokens))
    result.totalTokens = usage.total_tokens;
  return Object.keys(result).length ? result : undefined;
};

const createGeminiProvider = ({
  apiKey,
  requestTimeoutMs,
  maxRequestChars,
  maxOutputTokens,
  GeminiClient = GoogleGenAI,
}) => {
  const client = new GeminiClient({
    apiKey,
    httpOptions: { timeout: requestTimeoutMs },
  });

  return {
    async execute({ prompt, input = "", model, temperature, signal }) {
      if (!GEMINI_MODELS.includes(model)) {
        return {
          response: "",
          status: "failed",
          message: "The selected Gemini model is not supported.",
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
        const generationConfig = { max_output_tokens: maxOutputTokens };
        if (model === "gemini-3.5-flash-lite" && temperature != null) {
          generationConfig.temperature = temperature;
        }
        const request = {
          model,
          input: requestInput,
          store: false,
          generation_config: generationConfig,
        };
        const result = signal
          ? await client.interactions.create(request, {
              fetch_options: { signal },
            })
          : await client.interactions.create(request);
        if (typeof result.output_text !== "string") {
          return {
            response: "",
            status: "failed",
            message: "Gemini did not return generated text.",
          };
        }

        const usage = getUsage(result.usage);
        return {
          response: result.output_text,
          status: "succeeded",
          ...(usage ? { usage } : {}),
        };
      } catch (error) {
        return {
          response: "",
          status: "failed",
          message: getSafeErrorMessage(error),
        };
      }
    },
  };
};

module.exports = {
  DEFAULT_GEMINI_MODEL,
  GEMINI_MODELS,
  createGeminiProvider,
  getSafeErrorMessage,
  getUsage,
};
