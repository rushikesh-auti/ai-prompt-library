const express = require("express");
const rateLimit = require("express-rate-limit");
const authenticate = require("../middleware/authenticate");
const csrfProtection = require("../middleware/csrfProtection");
const validateRequest = require("../middleware/validateRequest");
const {
  emptyExecutionRequestSchema,
  comparisonSchema,
  executionSchema,
} = require("../validators/playgroundValidator");
const {
  createComparison,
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
  "/comparisons",
  rateLimit({
    windowMs: 60000,
    max: 6,
    standardHeaders: true,
    legacyHeaders: false,
  }),
  csrfProtection,
  validateRequest(comparisonSchema),
  createComparison,
);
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
