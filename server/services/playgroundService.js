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

const serializeExecutionSummary = (execution) => {
  const value =
    typeof execution.toObject === "function"
      ? execution.toObject()
      : execution;
  return {
    _id: value._id,
    sourceVersion: value.sourceVersion,
    promptTitle: value.promptTitle,
    provider: value.provider,
    model: value.model,
    status: value.status,
    message: value.message,
    createdAt: value.createdAt,
  };
};

const executeWithProvider = async ({
  resolvedPrompt,
  input,
  provider,
  model,
  temperature,
}) => {
  if (provider === "google-gemini" && !GEMINI_MODELS.includes(model)) {
    throw new ApiError(400, "The selected Gemini model is not supported");
  }
  const adapter = provider ? getProviderAdapter(provider) : null;
  return adapter
    ? adapter.execute({
        prompt: resolvedPrompt,
        input,
        provider,
        model,
        temperature,
      })
    : {
        response: "",
        status: "unavailable",
        message: "No AI provider adapter is configured.",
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
  const temperature = data.temperature ?? prompt.temperature ?? null;
  const result = await executeWithProvider({
    resolvedPrompt,
    input: data.input,
    provider,
    model,
    temperature,
  });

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

const getExecutionFilter = (ownerId, options) => {
  const filter = { owner: ownerId };
  if (options.provider) filter.provider = options.provider;
  if (options.model) filter.model = options.model;
  if (options.status) filter.status = options.status;
  if (options.dateFrom || options.dateTo) {
    filter.createdAt = {};
    if (options.dateFrom) {
      filter.createdAt.$gte = new Date(`${options.dateFrom}T00:00:00.000Z`);
    }
    if (options.dateTo) {
      const endDate = new Date(`${options.dateTo}T00:00:00.000Z`);
      endDate.setUTCDate(endDate.getUTCDate() + 1);
      filter.createdAt.$lt = endDate;
    }
  }
  if (options.search) {
    const search = new RegExp(
      options.search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
      "i",
    );
    filter.$or = [
      "promptTitle",
      "model",
      "provider",
      "resolvedPrompt",
      "input",
      "response",
      "message",
    ].map((field) => ({ [field]: search }));
  }
  return filter;
};

const listExecutions = async (ownerId, options) => {
  const filter = getExecutionFilter(ownerId, options);
  const total = await PlaygroundExecution.countDocuments(filter);
  const pages = Math.max(1, Math.ceil(total / options.limit));
  const page = Math.min(options.page, pages);
  const executions = await PlaygroundExecution.find(filter)
    .select("sourceVersion promptTitle provider model status message createdAt")
    .sort({ createdAt: -1, _id: -1 })
    .skip((page - 1) * options.limit)
    .limit(options.limit);

  return {
    executions: executions.map(serializeExecutionSummary),
    total,
    page,
    limit: options.limit,
    pages,
  };
};

const getExecution = async (id, ownerId) => {
  const execution = await PlaygroundExecution.findOne({
    _id: id,
    owner: ownerId,
  });
  if (!execution) throw new ApiError(404, "Execution not found");
  return serializeExecution(execution);
};

const retryExecution = async (id, ownerId) => {
  const previous = await PlaygroundExecution.findOne({
    _id: id,
    owner: ownerId,
  });
  if (!previous) throw new ApiError(404, "Execution not found");

  const result = await executeWithProvider({
    resolvedPrompt: previous.resolvedPrompt,
    input: previous.input,
    provider: previous.provider,
    model: previous.model,
    temperature: previous.temperature,
  });
  const execution = await PlaygroundExecution.create({
    owner: ownerId,
    sourcePrompt: previous.sourcePrompt,
    sourceVersion: previous.sourceVersion,
    promptTitle: previous.promptTitle,
    resolvedPrompt: previous.resolvedPrompt,
    variableValues: previous.variableValues,
    input: previous.input,
    provider: previous.provider,
    model: previous.model,
    temperature: previous.temperature,
    response: result.response,
    usage: result.usage,
    status: result.status,
    message: result.message || "",
  });
  return serializeExecution(execution);
};

const deleteExecution = async (id, ownerId) => {
  const execution = await PlaygroundExecution.findOneAndDelete({
    _id: id,
    owner: ownerId,
  });
  if (!execution) throw new ApiError(404, "Execution not found");
};

module.exports = {
  createExecution,
  deleteExecution,
  getExecution,
  listExecutions,
  retryExecution,
  runnablePromptFilter,
  serializeExecution,
};
