const mongoose = require("mongoose");
const Prompt = require("../models/Prompt");
const PromptComment = require("../models/PromptComment");
const PromptReport = require("../models/PromptReport");
const PromptCommunityInteraction = require("../models/PromptCommunityInteraction");
const User = require("../models/User");
const ApiError = require("../errors/ApiError");
const promptService = require("./promptService");

const activePromptFilter = { isDeleted: { $ne: true } };
const publicPromptFilter = (promptId) => ({
  _id: promptId,
  visibility: "public",
  ...activePromptFilter,
  $or: [{ owner: { $type: "objectId" } }, { isSample: true }],
});

const getPublicPrompt = async (promptId) => {
  const prompt = await Prompt.findOne(publicPromptFilter(promptId))
    .select("+owner")
    .populate({ path: "owner", select: "name createdAt" });
  if (!prompt) throw new ApiError(404, "Prompt not found");
  return prompt;
};

const getInteractionState = async (promptId, userId) => {
  const interaction = await PromptCommunityInteraction.findOne({
    prompt: promptId,
    user: userId,
  }).select("liked bookmarked rating");
  return interaction || { liked: false, bookmarked: false, rating: null };
};

const getRatingSummary = async (promptId) => {
  const [summary] = await PromptCommunityInteraction.aggregate([
    { $match: { prompt: new mongoose.Types.ObjectId(promptId), rating: { $ne: null } } },
    {
      $group: {
        _id: null,
        count: { $sum: 1 },
        average: { $avg: "$rating" },
      },
    },
    { $project: { _id: 0, count: 1, average: { $round: ["$average", 1] } } },
  ]);
  return summary || { count: 0, average: null };
};

const updateBooleanInteraction = async (promptId, userId, field, enabled) => {
  const prompt = await getPublicPrompt(promptId);
  let changed = false;
  try {
    const result = await PromptCommunityInteraction.updateOne(
      { prompt: promptId, user: userId, [field]: { $ne: enabled } },
      {
        $set: { [field]: enabled },
        $setOnInsert: { prompt: promptId, user: userId },
      },
      { upsert: true, runValidators: true },
    );
    changed = result.modifiedCount === 1 || result.upsertedCount === 1;
  } catch (error) {
    if (error.code !== 11000) throw error;
    const current = await getInteractionState(promptId, userId);
    if (current[field] !== enabled)
      return updateBooleanInteraction(promptId, userId, field, enabled);
  }

  if (changed && field === "liked") {
    await Prompt.updateOne(
      { _id: prompt._id },
      { $inc: { likeCount: enabled ? 1 : -1 } },
    );
  }
  const state = await getInteractionState(promptId, userId);
  const refreshedPrompt = await Prompt.findById(promptId).select("likeCount copyCount");
  return {
    ...(typeof state.toObject === "function" ? state.toObject() : state),
    likeCount: refreshedPrompt?.likeCount || 0,
    copyCount: refreshedPrompt?.copyCount || 0,
  };
};

const setLike = (promptId, userId, enabled) =>
  updateBooleanInteraction(promptId, userId, "liked", enabled);
const setBookmark = (promptId, userId, enabled) =>
  updateBooleanInteraction(promptId, userId, "bookmarked", enabled);

const setRating = async (promptId, userId, rating) => {
  await getPublicPrompt(promptId);
  try {
    await PromptCommunityInteraction.updateOne(
      { prompt: promptId, user: userId },
      {
        $set: { rating },
        $setOnInsert: { prompt: promptId, user: userId },
      },
      { upsert: true, runValidators: true },
    );
  } catch (error) {
    if (error.code !== 11000) throw error;
    await PromptCommunityInteraction.updateOne(
      { prompt: promptId, user: userId },
      { $set: { rating } },
      { runValidators: true },
    );
  }
  return {
    rating,
    summary: await getRatingSummary(promptId),
  };
};

const createCopy = async (promptId, userId) => {
  const source = await getPublicPrompt(promptId);
  const ownerId = source.owner?._id || source.owner;
  const creator = ownerId ? await User.findById(ownerId).select("name") : null;
  const copy = await promptService.create(
    {
      title: source.title,
      content: source.content,
      structuredPrompt: source.structuredPrompt,
      evaluationCriteria: source.evaluationCriteria,
      category: source.category,
      tags: source.tags,
      description: source.description,
      isTemplate: source.isTemplate,
      variables: source.variables,
      provider: source.provider,
      model: source.model,
      temperature: source.temperature,
      visibility: "private",
      copiedFrom: source._id,
      copiedFromCreatorName: creator?.name || "Curated library",
    },
    userId,
  );
  await Prompt.updateOne({ _id: source._id }, { $inc: { copyCount: 1 } });
  return copy;
};

const listBookmarks = async (userId, { page = 1, limit = 12 }) => {
  const offset = (page - 1) * limit;
  const [result] = await PromptCommunityInteraction.aggregate([
    { $match: { user: new mongoose.Types.ObjectId(userId), bookmarked: true } },
    {
      $lookup: {
        from: Prompt.collection.name,
        localField: "prompt",
        foreignField: "_id",
        as: "prompt",
      },
    },
    { $unwind: "$prompt" },
    {
      $match: {
        "prompt.visibility": "public",
        "prompt.isDeleted": { $ne: true },
        $or: [
          { "prompt.owner": { $type: "objectId" } },
          { "prompt.isSample": true },
        ],
      },
    },
    { $sort: { updatedAt: -1 } },
    {
      $facet: {
        metadata: [{ $count: "total" }],
        prompts: [
          { $skip: offset },
          { $limit: limit },
          {
            $lookup: {
              from: User.collection.name,
              localField: "prompt.owner",
              foreignField: "_id",
              as: "creator",
            },
          },
          { $unwind: { path: "$creator", preserveNullAndEmptyArrays: true } },
          {
            $project: {
              _id: "$prompt._id",
              title: "$prompt.title",
              content: "$prompt.content",
              structuredPrompt: "$prompt.structuredPrompt",
              evaluationCriteria: "$prompt.evaluationCriteria",
              category: "$prompt.category",
              tags: "$prompt.tags",
              description: "$prompt.description",
              isTemplate: "$prompt.isTemplate",
              variables: "$prompt.variables",
              provider: "$prompt.provider",
              model: "$prompt.model",
              temperature: "$prompt.temperature",
              isSample: "$prompt.isSample",
              visibility: "$prompt.visibility",
              publishedAt: "$prompt.publishedAt",
              createdAt: "$prompt.createdAt",
              likeCount: "$prompt.likeCount",
              copyCount: "$prompt.copyCount",
              creator: {
                $cond: [
                  { $ifNull: ["$creator._id", false] },
                  {
                    _id: "$creator._id",
                    name: "$creator.name",
                    createdAt: "$creator.createdAt",
                  },
                  null,
                ],
              },
              likedByMe: "$liked",
              bookmarkedByMe: "$bookmarked",
              myRating: "$rating",
            },
          },
        ],
      },
    },
  ]);
  const total = result?.metadata[0]?.total || 0;
  return {
    prompts: result?.prompts || [],
    total,
    page,
    limit,
    pages: Math.max(1, Math.ceil(total / limit)),
  };
};

const listComments = async (promptId, { page = 1, limit = 20 }) => {
  await getPublicPrompt(promptId);
  const query = { prompt: promptId };
  const [total, comments] = await Promise.all([
    PromptComment.countDocuments(query),
    PromptComment.find(query)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate({ path: "author", select: "name" }),
  ]);
  return {
    comments,
    total,
    page,
    limit,
    pages: Math.max(1, Math.ceil(total / limit)),
  };
};

const createComment = async (promptId, userId, content) => {
  await getPublicPrompt(promptId);
  const comment = await PromptComment.create({
    prompt: promptId,
    author: userId,
    content,
  });
  return comment.populate({ path: "author", select: "name" });
};

const updateComment = async (promptId, commentId, userId, content) => {
  await getPublicPrompt(promptId);
  const comment = await PromptComment.findOneAndUpdate(
    { _id: commentId, prompt: promptId, author: userId },
    { $set: { content } },
    { returnDocument: "after", runValidators: true },
  ).populate({ path: "author", select: "name" });
  if (!comment) throw new ApiError(404, "Comment not found");
  return comment;
};

const deleteComment = async (promptId, commentId, userId) => {
  await getPublicPrompt(promptId);
  const comment = await PromptComment.findOneAndDelete({
    _id: commentId,
    prompt: promptId,
    author: userId,
  });
  if (!comment) throw new ApiError(404, "Comment not found");
};

const createReport = async (promptId, userId, data) => {
  const prompt = await getPublicPrompt(promptId);
  const ownerId = prompt.owner?._id || prompt.owner;
  if (ownerId && String(ownerId) === String(userId))
    throw new ApiError(400, "You cannot report your own prompt");
  const existing = await PromptReport.exists({
    prompt: promptId,
    reporter: userId,
    active: true,
  });
  if (existing) throw new ApiError(409, "You already reported this prompt");
  return PromptReport.create({
    prompt: promptId,
    reporter: userId,
    reason: data.reason,
    details: data.details,
  });
};

module.exports = {
  getInteractionState,
  getRatingSummary,
  setLike,
  setBookmark,
  setRating,
  createCopy,
  listBookmarks,
  listComments,
  createComment,
  updateComment,
  deleteComment,
  createReport,
};
