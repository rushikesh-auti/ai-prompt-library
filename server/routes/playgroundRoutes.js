const express = require("express");
const authenticate = require("../middleware/authenticate");
const csrfProtection = require("../middleware/csrfProtection");
const validateRequest = require("../middleware/validateRequest");
const { executionSchema } = require("../validators/playgroundValidator");
const { createExecution } = require("../controllers/playgroundController");

const router = express.Router();
router.use(authenticate);
router.post(
  "/executions",
  csrfProtection,
  validateRequest(executionSchema),
  createExecution,
);

module.exports = router;
