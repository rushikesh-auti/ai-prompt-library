const Prompt = require("../models/Prompt");
const PlaygroundExecution = require("../models/PlaygroundExecution");
const ApiError = require("../errors/ApiError");
const { getProviderAdapter } = require("./providerRegistry");
const { DEFAULT_GEMINI_MODEL, GEMINI_MODELS } = require("./geminiProvider");
const {
  getMissingRequiredVariables,
  resolvePromptVariables,
} = require("../utils/promptVariables");

const runnablePromptFilter = (promptId, ownerId) => ({
  _id: promptId,
  isDeleted: { $ne: true },
  $or: [
    { owner: ownerId },
    {
      visibility: "public",
      $or: [{ owner: { $type: "objectId" } }, { isSample: true }],
    },
  ],
});

const serializeExecution = (execution) => {
  const value =
    typeof execution.toObject === "function"
      ? execution.toObject({ flattenMaps: true })
      : execution;
  const { owner, ...publicFields } = value;
  return {
    ...publicFields,
    variableValues:
      value.variableValues instanceof Map
        ? Object.fromEntries(value.variableValues)
        : value.variableValues || {},
  };
};

const createExecution = async (data, ownerId) => {
  const prompt = await Prompt.findOne(
    runnablePromptFilter(data.promptId, ownerId),
  ).select("+versionNumber");
  if (!prompt) throw new ApiError(404, "Prompt not found");

  const variables = prompt.variables || [];
  const variableNames = new Set(variables.map(({ name }) => name));
  if (
    Object.keys(data.variableValues).some((name) => !variableNames.has(name))
  ) {
    throw new ApiError(400, "Execution values must match the prompt variables");
  }

  const missing = getMissingRequiredVariables(variables, data.variableValues);
  if (missing.length) {
    throw new ApiError(400, "Required prompt variables are missing", missing);
  }

  const resolvedPrompt = resolvePromptVariables(
    prompt.content,
    variables,
    data.variableValues,
  );
  if (resolvedPrompt.length > 10000) {
    throw new ApiError(400, "Resolved prompt cannot exceed 10,000 characters");
  }

  const provider = data.provider ?? prompt.provider ?? null;
  const requestedModel = data.model ?? prompt.model ?? "";
  const model =
    provider === "google-gemini"
      ? requestedModel || DEFAULT_GEMINI_MODEL
      : requestedModel;
  if (provider === "google-gemini" && !GEMINI_MODELS.includes(model)) {
    throw new ApiError(400, "The selected Gemini model is not supported");
  }
  const temperature = data.temperature ?? prompt.temperature ?? null;
  const adapter = provider ? getProviderAdapter(provider) : null;
  const result = adapter
    ? await adapter.execute({
        prompt: resolvedPrompt,
        input: data.input,
        provider,
        model,
        temperature,
      })
    : {
        response: "",
        status: "unavailable",
        message: "No AI provider adapter is configured.",
      };

  const execution = await PlaygroundExecution.create({
    owner: ownerId,
    sourcePrompt: prompt._id,
    sourceVersion: prompt.versionNumber || null,
    promptTitle: prompt.title,
    resolvedPrompt,
    variableValues: data.variableValues,
    input: data.input,
    provider,
    model,
    temperature,
    response: result.response,
    usage: result.usage,
    status: result.status,
    message: result.message || "",
  });
  return serializeExecution(execution);
};

module.exports = { createExecution, runnablePromptFilter, serializeExecution };
