const Prompt = require("../models/Prompt");
const PlaygroundExecution = require("../models/PlaygroundExecution");
const ApiError = require("../errors/ApiError");
const { getProviderAdapter } = require("./providerRegistry");
const {
  DEFAULT_GEMINI_MODEL,
  GEMINI_MODELS,
  getSafeErrorMessage: getGeminiSafeErrorMessage,
} = require("./geminiProvider");
const { getSafeErrorMessage: getOllamaSafeErrorMessage } = require("./ollamaProvider");
const { validateModelSelections } = require("./modelCatalog");
const {
  getMissingRequiredVariables,
  resolvePromptVariables,
} = require("../utils/promptVariables");

const COMPARISON_MAX_CONCURRENCY = 2;
const COMPARISON_DEADLINE_MS = 65000;
const MAX_RESPONSE_CHARS = 100000;
const SUPPORTED_COMPARISON_PROVIDERS = new Set(["google-gemini", "ollama"]);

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
    recordType: value.recordType || "execution",
    sourceVersion: value.sourceVersion,
    promptTitle: value.promptTitle,
    provider: value.provider,
    model: value.model,
    status: value.status,
    message: value.message,
    ...(value.recordType === "comparison"
      ? {
          results: (value.results || []).map(
            ({ provider, model, status, durationMs }) => ({
              provider,
              model,
              status,
              durationMs,
            }),
          ),
        }
      : {}),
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

const resolveRunnablePrompt = async (promptId, ownerId, variableValues) => {
  const prompt = await Prompt.findOne(
    runnablePromptFilter(promptId, ownerId),
  ).select("+versionNumber");
  if (!prompt) throw new ApiError(404, "Prompt not found");

  const variables = prompt.variables || [];
  const variableNames = new Set(variables.map(({ name }) => name));
  if (
    Object.keys(variableValues).some((name) => !variableNames.has(name))
  ) {
    throw new ApiError(400, "Execution values must match the prompt variables");
  }

  const missing = getMissingRequiredVariables(variables, variableValues);
  if (missing.length) {
    throw new ApiError(400, "Required prompt variables are missing", missing);
  }

  const resolvedPrompt = resolvePromptVariables(
    prompt.content,
    variables,
    variableValues,
  );
  if (resolvedPrompt.length > 10000) {
    throw new ApiError(400, "Resolved prompt cannot exceed 10,000 characters");
  }
  return { prompt, resolvedPrompt };
};

const createExecution = async (data, ownerId) => {
  const { prompt, resolvedPrompt } = await resolveRunnablePrompt(
    data.promptId,
    ownerId,
    data.variableValues,
  );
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

const getSafeProviderErrorMessage = (provider, error) =>
  provider === "google-gemini"
    ? getGeminiSafeErrorMessage(error)
    : getOllamaSafeErrorMessage(error);

const normalizeUsage = (usage) => {
  if (!usage || typeof usage !== "object") return undefined;
  const normalized = {};
  for (const key of ["inputTokens", "outputTokens", "totalTokens"]) {
    if (Number.isSafeInteger(usage[key]) && usage[key] >= 0) {
      normalized[key] = usage[key];
    }
  }
  return Object.keys(normalized).length ? normalized : undefined;
};

const executeComparisonModel = async ({
  selection,
  resolvedPrompt,
  input,
  temperature,
  deadline,
}) => {
  const startedAt = Date.now();
  const completedAt = () => new Date();
  const adapter = getProviderAdapter(selection.provider);
  const remainingMs = deadline - startedAt;

  if (!adapter || remainingMs <= 0) {
    return {
      provider: selection.provider,
      model: selection.model,
      status: "failed",
      response: "",
      message: !adapter
        ? "The selected provider is unavailable."
        : "The comparison execution timed out.",
      durationMs: Math.max(0, Date.now() - startedAt),
      completedAt: completedAt(),
    };
  }

  const controller = new AbortController();
  let timeout;
  try {
    const result = await Promise.race([
      adapter.execute({
        prompt: resolvedPrompt,
        input,
        provider: selection.provider,
        model: selection.model,
        temperature,
        signal: controller.signal,
      }),
      new Promise((_, reject) => {
        timeout = setTimeout(() => {
          controller.abort();
          reject(new Error("comparison-timeout"));
        }, remainingMs);
      }),
    ]);

    if (!result || typeof result !== "object") {
      throw new Error("invalid-provider-result");
    }

    const succeeded = result.status === "succeeded";
    if (succeeded && typeof result.response !== "string") {
      return {
        provider: selection.provider,
        model: selection.model,
        status: "failed",
        response: "",
        message: "The provider returned an invalid response.",
        durationMs: Math.max(0, Date.now() - startedAt),
        completedAt: completedAt(),
      };
    }
    const response =
      typeof result.response === "string" ? result.response : "";
    const usage = normalizeUsage(result.usage);
    if (response.length > MAX_RESPONSE_CHARS) {
      return {
        provider: selection.provider,
        model: selection.model,
        status: "failed",
        response: "",
        message: "The model response exceeded the 100,000 character limit.",
        durationMs: Math.max(0, Date.now() - startedAt),
        ...(usage ? { usage } : {}),
        completedAt: completedAt(),
      };
    }

    return {
      provider: selection.provider,
      model: selection.model,
      status: succeeded ? "completed" : "failed",
      response,
      message:
        typeof result.message === "string" ? result.message.slice(0, 500) : "",
      durationMs: Math.max(0, Date.now() - startedAt),
      ...(usage ? { usage } : {}),
      completedAt: completedAt(),
    };
  } catch (error) {
    const isTimeout =
      error?.message === "comparison-timeout" ||
      error?.name === "AbortError" ||
      error?.name === "TimeoutError";
    return {
      provider: selection.provider,
      model: selection.model,
      status: "failed",
      response: "",
      message: isTimeout
        ? "The comparison execution timed out."
        : getSafeProviderErrorMessage(selection.provider, error),
      durationMs: Math.max(0, Date.now() - startedAt),
      completedAt: completedAt(),
    };
  } finally {
    clearTimeout(timeout);
  }
};

const executeComparisonModels = async ({
  selections,
  resolvedPrompt,
  input,
  temperature,
  deadline,
}) => {
  const results = new Array(selections.length);
  let nextIndex = 0;
  const runNext = async () => {
    while (nextIndex < selections.length) {
      const index = nextIndex++;
      const selection = selections[index];
      try {
        results[index] = await executeComparisonModel({
          selection,
          resolvedPrompt,
          input,
          temperature,
          deadline,
        });
      } catch (error) {
        results[index] = {
          provider: selection.provider,
          model: selection.model,
          status: "failed",
          response: "",
          message: getSafeProviderErrorMessage(selection.provider, error),
          durationMs: 0,
          completedAt: new Date(),
        };
      }
    }
  };
  await Promise.all(
    Array.from(
      { length: Math.min(COMPARISON_MAX_CONCURRENCY, selections.length) },
      runNext,
    ),
  );
  return results;
};

const createComparisonRecord = async ({
  ownerId,
  sourcePrompt,
  sourceVersion,
  promptTitle,
  resolvedPrompt,
  variableValues,
  input,
  temperature,
  selections,
  deadline,
}) => {
  const results = await executeComparisonModels({
    selections,
    resolvedPrompt,
    input,
    temperature,
    deadline,
  });
  const completedCount = results.filter(
    ({ status }) => status === "completed",
  ).length;
  const status =
    completedCount === results.length
      ? "completed"
      : completedCount > 0
        ? "partial"
        : "failed";
  const comparison = await PlaygroundExecution.create({
    recordType: "comparison",
    owner: ownerId,
    sourcePrompt,
    sourceVersion,
    promptTitle,
    resolvedPrompt,
    variableValues,
    input,
    provider: null,
    model: "",
    temperature,
    response: "",
    status,
    message: "",
    results,
  });
  return serializeExecution(comparison);
};

const createComparison = async (data, ownerId) => {
  if (
    !Array.isArray(data.models) ||
    data.models.length < 2 ||
    data.models.length > 4
  ) {
    throw new ApiError(400, "A comparison must select between two and four models");
  }
  const { prompt, resolvedPrompt } = await resolveRunnablePrompt(
    data.promptId,
    ownerId,
    data.variableValues,
  );
  const deadline = Date.now() + COMPARISON_DEADLINE_MS;
  if (
    data.models.some(
      ({ provider, model }) =>
        !SUPPORTED_COMPARISON_PROVIDERS.has(provider) || !model,
    )
  ) {
    throw new ApiError(400, "One or more selected models are invalid");
  }
  if (!(await validateModelSelections(data.models))) {
    throw new ApiError(
      400,
      "One or more selected models are unavailable or unsupported",
    );
  }

  return createComparisonRecord({
    ownerId,
    sourcePrompt: prompt._id,
    sourceVersion: prompt.versionNumber || null,
    promptTitle: prompt.title,
    resolvedPrompt,
    variableValues: data.variableValues,
    input: data.input,
    temperature: data.temperature ?? prompt.temperature ?? null,
    selections: data.models,
    deadline,
  });
};

const getExecutionFilter = (ownerId, options) => {
  const filter = { owner: ownerId };
  const addAlternative = (conditions) => {
    if (!filter.$and) filter.$and = [];
    filter.$and.push({ $or: conditions });
  };
  if (options.provider && options.model) {
    addAlternative([
      { provider: options.provider, model: options.model },
      {
        results: {
          $elemMatch: {
            provider: options.provider,
            model: options.model,
          },
        },
      },
    ]);
  } else if (options.provider) {
    addAlternative([
      { provider: options.provider },
      { "results.provider": options.provider },
    ]);
  } else if (options.model) {
    addAlternative([
      { model: options.model },
      { "results.model": options.model },
    ]);
  }
  if (options.status) {
    addAlternative([
      { status: options.status },
      { "results.status": options.status },
    ]);
  }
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
    addAlternative([
      "promptTitle",
      "model",
      "provider",
      "resolvedPrompt",
      "input",
      "response",
      "message",
      "results.provider",
      "results.model",
      "results.response",
      "results.message",
    ].map((field) => ({ [field]: search })));
  }
  return filter;
};

const listExecutions = async (ownerId, options) => {
  const filter = getExecutionFilter(ownerId, options);
  const total = await PlaygroundExecution.countDocuments(filter);
  const pages = Math.max(1, Math.ceil(total / options.limit));
  const page = Math.min(options.page, pages);
  const executions = await PlaygroundExecution.find(filter)
    .select(
      "recordType sourceVersion promptTitle provider model status message results.provider results.model results.status results.durationMs createdAt",
    )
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

  if (previous.recordType === "comparison") {
    const prompt = await Prompt.findOne(
      runnablePromptFilter(previous.sourcePrompt, ownerId),
    );
    if (!prompt) throw new ApiError(404, "Prompt not found");
    const deadline = Date.now() + COMPARISON_DEADLINE_MS;
    const selections = (previous.results || []).map(({ provider, model }) => ({
      provider,
      model,
    }));
    if (
      selections.length < 2 ||
      selections.length > 4 ||
      !(await validateModelSelections(selections))
    ) {
      throw new ApiError(
        400,
        "One or more selected models are unavailable or unsupported",
      );
    }
    return createComparisonRecord({
      ownerId,
      sourcePrompt: previous.sourcePrompt,
      sourceVersion: previous.sourceVersion,
      promptTitle: previous.promptTitle,
      resolvedPrompt: previous.resolvedPrompt,
      variableValues: previous.variableValues,
      input: previous.input,
      temperature: previous.temperature,
      selections,
      deadline,
    });
  }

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
  createComparison,
  createExecution,
  deleteExecution,
  getExecution,
  listExecutions,
  retryExecution,
  runnablePromptFilter,
  serializeExecution,
};
