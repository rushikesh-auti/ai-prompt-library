const express = require("express");
const authenticate = require("../middleware/authenticate");
const optionalAuthenticate = require("../middleware/optionalAuthenticate");
const csrfProtection = require("../middleware/csrfProtection");
const validateRequest = require("../middleware/validateRequest");
const communityController = require("../controllers/communityController");
const {
  commentSchema,
  interactionSchema,
  ratingSchema,
  reportSchema,
} = require("../validators/communityValidator");

const router = express.Router();
router.get(
  "/creators/:id",
  communityController.getCreatorProfile,
);
router.get(
  "/creators/:id/prompts",
  optionalAuthenticate,
  communityController.getCreatorPrompts,
);
router.get(
  "/community/prompts/:id/comments",
  communityController.listComments,
);

router.get(
  "/community/bookmarks",
  authenticate,
  communityController.getBookmarks,
);
router.post(
  "/community/prompts/:id/copies",
  authenticate,
  csrfProtection,
  communityController.createCopy,
);
router.put(
  "/community/prompts/:id/like",
  authenticate,
  csrfProtection,
  validateRequest(interactionSchema),
  communityController.setLike,
);
router.put(
  "/community/prompts/:id/bookmark",
  authenticate,
  csrfProtection,
  validateRequest(interactionSchema),
  communityController.setBookmark,
);
router.put(
  "/community/prompts/:id/rating",
  authenticate,
  csrfProtection,
  validateRequest(ratingSchema),
  communityController.setRating,
);
router.post(
  "/community/prompts/:id/comments",
  authenticate,
  csrfProtection,
  validateRequest(commentSchema),
  communityController.createComment,
);
router.put(
  "/community/prompts/:id/comments/:commentId",
  authenticate,
  csrfProtection,
  validateRequest(commentSchema),
  communityController.updateComment,
);
router.delete(
  "/community/prompts/:id/comments/:commentId",
  authenticate,
  csrfProtection,
  communityController.deleteComment,
);
router.post(
  "/community/prompts/:id/reports",
  authenticate,
  csrfProtection,
  validateRequest(reportSchema),
  communityController.createReport,
);

module.exports = router;
