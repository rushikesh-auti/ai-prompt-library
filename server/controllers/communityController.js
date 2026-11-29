const mongoose = require("mongoose");
const promptService = require("../services/promptService");
const communityService = require("../services/communityService");
const ApiError = require("../errors/ApiError");
const { formatZodIssues } = require("../validators/promptValidator");
const {
  exploreQuerySchema,
  communityCreatorQuerySchema,
  commentSchema,
  interactionSchema,
  ratingSchema,
  reportSchema,
  interactionQuerySchema,
} = require("../validators/communityValidator");

const assertValidId = (id) => {
  if (!mongoose.Types.ObjectId.isValid(id)) throw new ApiError(400, "Invalid ID");
};
const parseQuery = (schema, query, res) => {
  const parsed = schema.safeParse(query);
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      message: "Validation failed",
      errors: formatZodIssues(parsed.error.issues),
    });
    return null;
  }
  return parsed.data;
};
const sendPage = (res, result) =>
  res.status(200).json({
    success: true,
    count: result.total,
    data: result.prompts,
    pagination: {
      total: result.total,
      page: result.page,
      limit: result.limit,
      pages: result.pages,
    },
  });

const explorePrompts = async (req, res) => {
  const options = parseQuery(exploreQuerySchema, req.query, res);
  if (!options) return;
  return sendPage(
    res,
    await promptService.explore(options, req.user?._id),
  );
};

const getPublicPrompt = async (req, res) => {
  assertValidId(req.params.id);
  const [prompt, ratings] = await Promise.all([
    promptService.getPublicById(req.params.id, req.user?._id),
    communityService.getRatingSummary(req.params.id),
  ]);
  return res.status(200).json({
    success: true,
    data: { ...prompt, ratings },
  });
};

const getCreatorProfile = async (req, res) => {
  assertValidId(req.params.id);
  return res.status(200).json({
    success: true,
    data: await promptService.getCreatorProfile(req.params.id),
  });
};

const getCreatorPrompts = async (req, res) => {
  assertValidId(req.params.id);
  const options = parseQuery(communityCreatorQuerySchema, req.query, res);
  if (!options) return;
  return sendPage(
    res,
    await promptService.getCreatorPrompts(req.params.id, options, req.user?._id),
  );
};

const getBookmarks = async (req, res) => {
  const options = parseQuery(interactionQuerySchema, req.query, res);
  if (!options) return;
  return sendPage(res, await communityService.listBookmarks(req.user._id, options));
};

const listComments = async (req, res) => {
  assertValidId(req.params.id);
  const options = parseQuery(interactionQuerySchema, req.query, res);
  if (!options) return;
  const result = await communityService.listComments(req.params.id, options);
  return res.status(200).json({
    success: true,
    count: result.total,
    data: result.comments,
    pagination: {
      total: result.total,
      page: result.page,
      limit: result.limit,
      pages: result.pages,
    },
  });
};

const createComment = async (req, res) => {
  assertValidId(req.params.id);
  const comment = await communityService.createComment(
    req.params.id,
    req.user._id,
    req.validatedBody.content,
  );
  return res.status(201).json({ success: true, data: comment });
};

const updateComment = async (req, res) => {
  assertValidId(req.params.id);
  assertValidId(req.params.commentId);
  const comment = await communityService.updateComment(
    req.params.id,
    req.params.commentId,
    req.user._id,
    req.validatedBody.content,
  );
  return res.status(200).json({ success: true, data: comment });
};

const deleteComment = async (req, res) => {
  assertValidId(req.params.id);
  assertValidId(req.params.commentId);
  await communityService.deleteComment(
    req.params.id,
    req.params.commentId,
    req.user._id,
  );
  return res.status(200).json({ success: true, message: "Comment deleted" });
};

const setLike = async (req, res) => {
  assertValidId(req.params.id);
  const data = await communityService.setLike(
    req.params.id,
    req.user._id,
    req.validatedBody.enabled,
  );
  return res.status(200).json({ success: true, data });
};

const setBookmark = async (req, res) => {
  assertValidId(req.params.id);
  const data = await communityService.setBookmark(
    req.params.id,
    req.user._id,
    req.validatedBody.enabled,
  );
  return res.status(200).json({ success: true, data });
};

const setRating = async (req, res) => {
  assertValidId(req.params.id);
  const data = await communityService.setRating(
    req.params.id,
    req.user._id,
    req.validatedBody.rating,
  );
  return res.status(200).json({ success: true, data });
};

const createCopy = async (req, res) => {
  assertValidId(req.params.id);
  const data = await communityService.createCopy(req.params.id, req.user._id);
  return res.status(201).json({
    success: true,
    message: "Prompt copied to your private library",
    data,
  });
};

const createReport = async (req, res) => {
  assertValidId(req.params.id);
  const data = await communityService.createReport(
    req.params.id,
    req.user._id,
    req.validatedBody,
  );
  return res.status(201).json({ success: true, data });
};

module.exports = {
  explorePrompts,
  getPublicPrompt,
  getCreatorProfile,
  getCreatorPrompts,
  getBookmarks,
  listComments,
  createComment,
  updateComment,
  deleteComment,
  setLike,
  setBookmark,
  setRating,
  createCopy,
  createReport,
  parseQuery,
  assertValidId,
  validators: {
    commentSchema,
    interactionSchema,
    ratingSchema,
    reportSchema,
  },
};
