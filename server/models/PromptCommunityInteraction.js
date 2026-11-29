const mongoose = require("mongoose");

const promptCommunityInteractionSchema = new mongoose.Schema(
  {
    prompt: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Prompt",
      required: true,
      immutable: true,
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      immutable: true,
    },
    liked: { type: Boolean, default: false },
    bookmarked: { type: Boolean, default: false },
    rating: { type: Number, min: 1, max: 5, default: null },
  },
  { timestamps: true },
);

promptCommunityInteractionSchema.index({ prompt: 1, user: 1 }, { unique: true });
promptCommunityInteractionSchema.index({ user: 1, bookmarked: 1, updatedAt: -1 });
promptCommunityInteractionSchema.index({ user: 1, liked: 1, updatedAt: -1 });

module.exports = mongoose.model(
  "PromptCommunityInteraction",
  promptCommunityInteractionSchema,
);
