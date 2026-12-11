const { loadEnvironment } = require("../config/env");

const validEnvironment = {
  MONGO_URI: "mongodb://localhost:27017/ai-prompt-library",
  JWT_SECRET: "a-valid-test-secret-with-at-least-32-characters",
};

describe("server environment configuration", () => {
  test("defaults Ollama to localhost and applies request limits", () => {
    const config = loadEnvironment(validEnvironment);

    expect(config).toMatchObject({
      OLLAMA_BASE_URL: "http://localhost:11434",
      OLLAMA_REQUEST_TIMEOUT_MS: 30000,
      OLLAMA_MAX_REQUEST_CHARS: 20000,
      OLLAMA_MAX_OUTPUT_TOKENS: 2048,
    });
  });

  test("accepts a server-configured Ollama origin and rejects URL credentials or paths", () => {
    expect(
      loadEnvironment({
        ...validEnvironment,
        OLLAMA_BASE_URL: "http://ollama.internal:11434",
      }).OLLAMA_BASE_URL,
    ).toBe("http://ollama.internal:11434");

    for (const OLLAMA_BASE_URL of [
      "ftp://ollama.internal",
      "http://user:password@localhost:11434",
      "http://localhost:11434/api",
    ]) {
      expect(() =>
        loadEnvironment({ ...validEnvironment, OLLAMA_BASE_URL }),
      ).toThrow(/OLLAMA_BASE_URL/);
    }
  });

  test("caps provider request timeouts below the comparison deadline", () => {
    expect(() =>
      loadEnvironment({
        ...validEnvironment,
        GEMINI_REQUEST_TIMEOUT_MS: "60001",
      }),
    ).toThrow(/GEMINI_REQUEST_TIMEOUT_MS/);
    expect(() =>
      loadEnvironment({
        ...validEnvironment,
        OLLAMA_REQUEST_TIMEOUT_MS: "60001",
      }),
    ).toThrow(/OLLAMA_REQUEST_TIMEOUT_MS/);
  });
});
