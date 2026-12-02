const request = require("supertest");
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const playgroundService = require("../services/playgroundService");
const createApp = require("../app");

jest.mock("../models/User", () => ({ findById: jest.fn() }));
jest.mock("../services/playgroundService", () => ({
  createExecution: jest.fn(),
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

describe("playground API", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    User.findById.mockResolvedValue({ _id: userId, isActive: true });
    playgroundService.createExecution.mockResolvedValue({
      _id: "507f1f77bcf86cd799439013",
      status: "unavailable",
    });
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
});
