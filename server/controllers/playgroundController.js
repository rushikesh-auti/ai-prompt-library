const mongoose = require("mongoose");
const playgroundService = require("../services/playgroundService");
const modelCatalog = require("../services/modelCatalog");
const ApiError = require("../errors/ApiError");
const { executionQuerySchema } = require("../validators/playgroundValidator");
const { formatZodIssues } = require("../validators/promptValidator");

const assertValidExecutionId = (id) => {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new ApiError(400, "Invalid execution ID");
  }
};
const createExecution = async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.validatedBody.promptId)) {
    throw new ApiError(400, "Invalid prompt ID");
  }
  const data = await playgroundService.createExecution(
    req.validatedBody,
    req.user._id,
  );
  return res.status(201).json({ success: true, data });
};

const createComparison = async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.validatedBody.promptId)) {
    throw new ApiError(400, "Invalid prompt ID");
  }
  const data = await playgroundService.createComparison(
    req.validatedBody,
    req.user._id,
  );
  return res.status(201).json({ success: true, data });
};

const listModels = async (_req, res) => {
  const data = await modelCatalog.getModelCatalog();
  return res.status(200).json({ success: true, data });
};

const listExecutions = async (req, res) => {
  const parsed = executionQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    return res.status(400).json({
      success: false,
      message: "Validation failed",
      errors: formatZodIssues(parsed.error.issues),
    });
  }
  const result = await playgroundService.listExecutions(
    req.user._id,
    parsed.data,
  );
  return res.status(200).json({
    success: true,
    count: result.total,
    data: result.executions,
    pagination: {
      total: result.total,
      page: result.page,
      limit: result.limit,
      pages: result.pages,
    },
  });
};

const getExecution = async (req, res) => {
  assertValidExecutionId(req.params.id);
  const data = await playgroundService.getExecution(
    req.params.id,
    req.user._id,
  );
  return res.status(200).json({ success: true, data });
};

const retryExecution = async (req, res) => {
  assertValidExecutionId(req.params.id);
  const data = await playgroundService.retryExecution(
    req.params.id,
    req.user._id,
  );
  return res.status(201).json({ success: true, data });
};

const deleteExecution = async (req, res) => {
  assertValidExecutionId(req.params.id);
  await playgroundService.deleteExecution(req.params.id, req.user._id);
  return res
    .status(200)
    .json({ success: true, message: "Execution deleted" });
};

module.exports = {
  createComparison,
  createExecution,
  deleteExecution,
  getExecution,
  listModels,
  listExecutions,
  retryExecution,
};
