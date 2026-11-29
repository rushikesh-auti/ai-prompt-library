const mongoose = require("mongoose");

const promptCommentSchema = new mongoose.Schema(
  {
    prompt: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Prompt",
      required: true,
      immutable: true,
    },
    author: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      immutable: true,
    },
    content: { type: String, required: true, trim: true, minlength: 1, maxlength: 2000 },
  },
  { timestamps: true },
);

promptCommentSchema.index({ prompt: 1, createdAt: -1 });
promptCommentSchema.index({ author: 1, createdAt: -1 });

module.exports = mongoose.model("PromptComment", promptCommentSchema);
