const mongoose = require("mongoose");
const playgroundService = require("../services/playgroundService");
const ApiError = require("../errors/ApiError");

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

module.exports = { createExecution };
