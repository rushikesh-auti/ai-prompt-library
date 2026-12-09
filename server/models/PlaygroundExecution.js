const mongoose = require("mongoose");

const comparisonResultSchema = new mongoose.Schema(
  {
    provider: {
      type: String,
      enum: ["google-gemini", "ollama"],
      required: true,
    },
    model: { type: String, trim: true, required: true, maxlength: 100 },
    status: { type: String, enum: ["completed", "failed"], required: true },
    response: { type: String, maxlength: 100000, default: "" },
    message: { type: String, trim: true, maxlength: 500, default: "" },
    durationMs: { type: Number, min: 0, required: true },
    usage: {
      inputTokens: { type: Number, min: 0 },
      outputTokens: { type: Number, min: 0 },
      totalTokens: { type: Number, min: 0 },
    },
    completedAt: { type: Date, required: true },
  },
  { _id: false },
);

const playgroundExecutionSchema = new mongoose.Schema(
  {
    recordType: {
      type: String,
      enum: ["execution", "comparison"],
      default: "execution",
    },
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      immutable: true,
      select: false,
    },
    sourcePrompt: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Prompt",
      required: true,
      immutable: true,
    },
    sourceVersion: { type: Number, min: 1, default: null },
    promptTitle: { type: String, required: true, maxlength: 100 },
    resolvedPrompt: { type: String, required: true, maxlength: 10000 },
    variableValues: {
      type: Map,
      of: { type: String, maxlength: 1000 },
      default: {},
    },
    input: { type: String, maxlength: 10000, default: "" },
    provider: {
      type: String,
      enum: ["openai", "google-gemini", "anthropic", "ollama", null],
      default: null,
    },
    model: { type: String, trim: true, maxlength: 100, default: "" },
    temperature: { type: Number, min: 0, max: 2, default: null },
    response: { type: String, maxlength: 100000, default: "" },
    usage: {
      inputTokens: { type: Number, min: 0 },
      outputTokens: { type: Number, min: 0 },
      totalTokens: { type: Number, min: 0 },
    },
    status: {
      type: String,
      enum: ["succeeded", "failed", "unavailable", "completed", "partial"],
      required: true,
    },
    message: { type: String, trim: true, maxlength: 500, default: "" },
    results: {
      type: [comparisonResultSchema],
      default: undefined,
      validate: [
        (results) => !results || results.length <= 4,
        "A comparison cannot exceed four results",
      ],
    },
  },
  { timestamps: true },
);

playgroundExecutionSchema.index({ owner: 1, createdAt: -1 });

module.exports = mongoose.model(
  "PlaygroundExecution",
  playgroundExecutionSchema,
);
