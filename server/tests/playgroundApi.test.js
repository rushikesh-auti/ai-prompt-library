const request = require("supertest");
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const playgroundService = require("../services/playgroundService");
const modelCatalog = require("../services/modelCatalog");
const createApp = require("../app");

jest.mock("../models/User", () => ({ findById: jest.fn() }));
jest.mock("../services/playgroundService", () => ({
  createComparison: jest.fn(),
  createExecution: jest.fn(),
  deleteExecution: jest.fn(),
  getExecution: jest.fn(),
  listExecutions: jest.fn(),
  retryExecution: jest.fn(),
}));
jest.mock("../services/modelCatalog", () => ({
  getModelCatalog: jest.fn(),
}));

const userId = "507f1f77bcf86cd799439012";
const secret = "test-secret-that-is-long-enough-for-the-jwt";
const csrfToken = "playground-test-csrf";
const app = createApp({
  JWT_SECRET: secret,
  corsOrigins: ["http://localhost:5173"],
  RATE_LIMIT_WINDOW_MS: 60000,
  RATE_LIMIT_MAX: 1000,
});
const authenticatedRequest = () => {
  const token = jwt.sign({ sub: userId, csrf: csrfToken }, secret);
  return request(app)
    .post("/api/playground/executions")
    .set({
      Cookie: `auth_token=${token}; csrf_token=${csrfToken}`,
      Origin: "http://localhost:5173",
      "X-CSRF-Token": csrfToken,
    });
};
const authenticatedComparisonRequest = () => {
  const token = jwt.sign({ sub: userId, csrf: csrfToken }, secret);
  return request(app)
    .post("/api/playground/comparisons")
    .set({
      Cookie: `auth_token=${token}; csrf_token=${csrfToken}`,
      Origin: "http://localhost:5173",
      "X-CSRF-Token": csrfToken,
    });
};

describe("playground API", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    User.findById.mockResolvedValue({ _id: userId, isActive: true });
    playgroundService.createExecution.mockResolvedValue({
      _id: "507f1f77bcf86cd799439013",
      status: "unavailable",
    });
    playgroundService.createComparison.mockResolvedValue({
      _id: "507f1f77bcf86cd799439015",
      recordType: "comparison",
      status: "partial",
      results: [],
    });
    playgroundService.listExecutions.mockResolvedValue({
      executions: [],
      total: 0,
      page: 1,
      limit: 20,
      pages: 1,
    });
    playgroundService.getExecution.mockResolvedValue({
      _id: "507f1f77bcf86cd799439013",
    });
    playgroundService.retryExecution.mockResolvedValue({
      _id: "507f1f77bcf86cd799439014",
      status: "succeeded",
    });
    playgroundService.deleteExecution.mockResolvedValue(undefined);
    modelCatalog.getModelCatalog.mockResolvedValue({
      providers: [
        {
          id: "ollama",
          name: "Ollama",
          available: true,
          models: [{ id: "llama3.2", name: "llama3.2", available: true }],
        },
      ],
    });
  });

  test("returns the authenticated provider model catalog", async () => {
    await request(app)
      .get("/api/playground/models")
      .set("Cookie", `auth_token=${jwt.sign({ sub: userId }, secret)}`)
      .expect(200, {
        success: true,
        data: {
          providers: [
            {
              id: "ollama",
              name: "Ollama",
              available: true,
              models: [
                { id: "llama3.2", name: "llama3.2", available: true },
              ],
            },
          ],
        },
      });

    expect(modelCatalog.getModelCatalog).toHaveBeenCalledTimes(1);
    await request(app).get("/api/playground/models").expect(401);
  });

  test("requires authentication and CSRF protection", async () => {
    await request(app)
      .post("/api/playground/executions")
      .send({ promptId: "507f1f77bcf86cd799439011" })
      .expect(401);

    const token = jwt.sign({ sub: userId, csrf: csrfToken }, secret);
    await request(app)
      .post("/api/playground/executions")
      .set({
        Cookie: `auth_token=${token}; csrf_token=${csrfToken}`,
        Origin: "http://localhost:5173",
      })
      .send({ promptId: "507f1f77bcf86cd799439011" })
      .expect(403);
  });

  test("validates the request and derives execution ownership from the session", async () => {
    await authenticatedRequest()
      .send({
        promptId: "507f1f77bcf86cd799439011",
        variableValues: { topic: "Launch" },
        input: "Make this concise.",
      })
      .expect(201, {
        success: true,
        data: {
          _id: "507f1f77bcf86cd799439013",
          status: "unavailable",
        },
      });

    expect(playgroundService.createExecution).toHaveBeenCalledWith(
      {
        promptId: "507f1f77bcf86cd799439011",
        variableValues: { topic: "Launch" },
        input: "Make this concise.",
      },
      userId,
    );

    await authenticatedRequest()
      .send({
        promptId: "invalid-id",
        variableValues: {},
        input: "",
      })
      .expect(400);
    await authenticatedRequest()
      .send({
        promptId: "507f1f77bcf86cd799439011",
        owner: "507f1f77bcf86cd799439099",
        variableValues: {},
        input: "",
      })
      .expect(400);
    await authenticatedRequest()
      .send({
        promptId: "507f1f77bcf86cd799439011",
        variableValues: { "invalid-name": "value" },
        input: "",
      })
      .expect(400);
    await authenticatedRequest()
      .send({
        promptId: "507f1f77bcf86cd799439011",
        variableValues: {},
        input: "x".repeat(10001),
      })
      .expect(400);
    await authenticatedRequest()
      .send({
        promptId: "507f1f77bcf86cd799439011",
        variableValues: Object.fromEntries(
          Array.from({ length: 51 }, (_value, index) => [`value${index}`, "x"]),
        ),
        input: "",
      })
      .expect(400);
    expect(playgroundService.createExecution).toHaveBeenCalledTimes(1);
  });

  test("creates comparisons with authenticated ownership and strict request validation", async () => {
    const body = {
      promptId: "507f1f77bcf86cd799439011",
      variableValues: { topic: "Launch" },
      input: "Keep it concise",
      models: [
        { provider: "google-gemini", model: "gemini-3.8-flash" },
        { provider: "ollama", model: "llama3.2:latest" },
      ],
    };

    await authenticatedComparisonRequest().send(body).expect(201, {
      success: true,
      data: {
        _id: "507f1f77bcf86cd799439015",
        recordType: "comparison",
        status: "partial",
        results: [],
      },
    });
    expect(playgroundService.createComparison).toHaveBeenCalledWith(
      body,
      userId,
    );

    await authenticatedComparisonRequest()
      .send({ ...body, owner: userId })
      .expect(400);
    await authenticatedComparisonRequest()
      .send({
        ...body,
        models: [{ provider: "google-gemini", model: "gemini-3.8-flash" }],
      })
      .expect(400);
    expect(playgroundService.createComparison).toHaveBeenCalledTimes(1);
    await request(app)
      .post("/api/playground/comparisons")
      .send(body)
      .expect(401);
  });

  test("lists validated history using the authenticated owner and server pagination", async () => {
    playgroundService.listExecutions.mockResolvedValue({
      executions: [],
      total: 14,
      page: 2,
      limit: 10,
      pages: 2,
    });
    await request(app)
      .get("/api/playground/executions")
      .query({
        search: "  launch ",
        provider: "google-gemini",
        status: "failed",
        dateFrom: "2026-01-02",
        dateTo: "2026-01-03",
        page: "2",
        limit: "10",
      })
      .set("Cookie", `auth_token=${jwt.sign({ sub: userId }, secret)}`)
      .expect(200, {
        success: true,
        count: 14,
        data: [],
        pagination: { total: 14, page: 2, limit: 10, pages: 2 },
      });

    expect(playgroundService.listExecutions).toHaveBeenCalledWith(userId, {
      search: "launch",
      provider: "google-gemini",
      status: "failed",
      dateFrom: "2026-01-02",
      dateTo: "2026-01-03",
      page: 2,
      limit: 10,
    });

    await request(app)
      .get("/api/playground/executions")
      .query({ page: "0" })
      .set("Cookie", `auth_token=${jwt.sign({ sub: userId }, secret)}`)
      .expect(400);
    expect(playgroundService.listExecutions).toHaveBeenCalledTimes(1);
  });

  test("requires authentication and scopes details to the session owner", async () => {
    await request(app).get("/api/playground/executions").expect(401);

    await request(app)
      .get("/api/playground/executions/invalid")
      .set("Cookie", `auth_token=${jwt.sign({ sub: userId }, secret)}`)
      .expect(400);

    await request(app)
      .get("/api/playground/executions/507f1f77bcf86cd799439013")
      .set("Cookie", `auth_token=${jwt.sign({ sub: userId }, secret)}`)
      .expect(200);
    expect(playgroundService.getExecution).toHaveBeenCalledWith(
      "507f1f77bcf86cd799439013",
      userId,
    );
  });

  test("protects retry and delete with CSRF and always passes the session owner", async () => {
    const executionId = "507f1f77bcf86cd799439013";
    const token = jwt.sign({ sub: userId, csrf: csrfToken }, secret);

    await request(app)
      .post(`/api/playground/executions/${executionId}/retry`)
      .set({
        Cookie: `auth_token=${token}; csrf_token=${csrfToken}`,
        Origin: "http://localhost:5173",
      })
      .expect(403);

    await request(app)
      .post(`/api/playground/executions/${executionId}/retry`)
      .set({
        Cookie: `auth_token=${token}; csrf_token=${csrfToken}`,
        Origin: "http://localhost:5173",
        "X-CSRF-Token": csrfToken,
      })
      .send({ owner: userId })
      .expect(400);

    await request(app)
      .delete(`/api/playground/executions/${executionId}`)
      .set({
        Cookie: `auth_token=${token}; csrf_token=${csrfToken}`,
        Origin: "http://localhost:5173",
      })
      .expect(403);

    await request(app)
      .post(`/api/playground/executions/${executionId}/retry`)
      .set({
        Cookie: `auth_token=${token}; csrf_token=${csrfToken}`,
        Origin: "http://localhost:5173",
        "X-CSRF-Token": csrfToken,
      })
      .expect(201);
    expect(playgroundService.retryExecution).toHaveBeenCalledWith(
      executionId,
      userId,
    );

    await request(app)
      .delete(`/api/playground/executions/${executionId}`)
      .set({
        Cookie: `auth_token=${token}; csrf_token=${csrfToken}`,
        Origin: "http://localhost:5173",
        "X-CSRF-Token": csrfToken,
      })
      .expect(200);
    expect(playgroundService.deleteExecution).toHaveBeenCalledWith(
      executionId,
      userId,
    );
  });
});
