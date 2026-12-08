const express = require("express");
const authenticate = require("../middleware/authenticate");
const csrfProtection = require("../middleware/csrfProtection");
const validateRequest = require("../middleware/validateRequest");
const {
  emptyExecutionRequestSchema,
  executionSchema,
} = require("../validators/playgroundValidator");
const {
  createExecution,
  deleteExecution,
  getExecution,
  listModels,
  listExecutions,
  retryExecution,
} = require("../controllers/playgroundController");

const router = express.Router();
router.use(authenticate);
router.get("/models", listModels);
router.get("/executions", listExecutions);
router.post(
  "/executions",
  csrfProtection,
  validateRequest(executionSchema),
  createExecution,
);
router.get("/executions/:id", getExecution);
router.post(
  "/executions/:id/retry",
  csrfProtection,
  validateRequest(emptyExecutionRequestSchema),
  retryExecution,
);
router.delete(
  "/executions/:id",
  csrfProtection,
  validateRequest(emptyExecutionRequestSchema),
  deleteExecution,
);

module.exports = router;
