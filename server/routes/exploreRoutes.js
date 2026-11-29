const express = require("express");
const optionalAuthenticate = require("../middleware/optionalAuthenticate");
const communityController = require("../controllers/communityController");

const router = express.Router();
router.get("/", optionalAuthenticate, communityController.explorePrompts);
router.get("/:id", optionalAuthenticate, communityController.getPublicPrompt);
module.exports = router;
