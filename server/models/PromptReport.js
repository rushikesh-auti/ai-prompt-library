const mongoose = require("mongoose");

const promptReportSchema = new mongoose.Schema(
  {
    prompt: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Prompt",
      required: true,
      immutable: true,
    },
    reporter: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      immutable: true,
    },
    reason: {
      type: String,
      enum: ["spam", "inappropriate", "copyright", "misleading", "other"],
      required: true,
    },
    details: { type: String, trim: true, maxlength: 1000, default: "" },
    status: {
      type: String,
      enum: ["open", "reviewing", "resolved", "dismissed"],
      default: "open",
    },
    active: { type: Boolean, default: true },
  },
  { timestamps: true },
);

promptReportSchema.index(
  { prompt: 1, reporter: 1 },
  { unique: true, partialFilterExpression: { active: true } },
);
promptReportSchema.index({ status: 1, createdAt: 1 });

module.exports = mongoose.model("PromptReport", promptReportSchema);
