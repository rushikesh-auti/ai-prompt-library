require("dotenv").config();
const createApp = require("./app");
const { loadEnvironment } = require("./config/env");
const { connectDB, disconnectDB } = require("./config/db");
const { configureProviders } = require("./services/configureProviders");

const startServer = async () => {
  const config = loadEnvironment();
  configureProviders(config);
  await connectDB(config.MONGO_URI);
  const appConfig = { ...config };
  delete appConfig.GEMINI_API_KEY;
  delete appConfig.OLLAMA_BASE_URL;
  delete appConfig.OLLAMA_REQUEST_TIMEOUT_MS;
  delete appConfig.OLLAMA_MAX_REQUEST_CHARS;
  delete appConfig.OLLAMA_MAX_OUTPUT_TOKENS;
  const app = createApp(appConfig);
  const server = app.listen(config.PORT, () => console.log(`Server running on http://localhost:${config.PORT}`));
  let shuttingDown = false;
  const shutdown = async (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`${signal} received; shutting down gracefully`);
    server.close(async () => { await disconnectDB(); process.exit(0); });
  };
  process.once("SIGTERM", () => shutdown("SIGTERM"));
  process.once("SIGINT", () => shutdown("SIGINT"));
  return server;
};
if (require.main === module) startServer().catch((error) => { console.error(`Server startup failed: ${error.message}`); process.exit(1); });
module.exports = { startServer };
