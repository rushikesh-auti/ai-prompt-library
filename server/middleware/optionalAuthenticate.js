const jwt = require("jsonwebtoken");
const User = require("../models/User");

const optionalAuthenticate = async (req, _res, next) => {
  const token = req.cookies?.auth_token;
  if (!token) return next();

  let payload;
  try {
    payload = jwt.verify(token, req.app.locals.config.JWT_SECRET);
  } catch (error) {
    if (
      error.name === "TokenExpiredError" ||
      error.name === "JsonWebTokenError" ||
      error.name === "NotBeforeError"
    )
      return next();
    return next(error);
  }

  const user = await User.findById(payload.sub);
  if (user?.isActive) {
    req.user = user;
    req.auth = payload;
  }
  return next();
};

module.exports = optionalAuthenticate;
