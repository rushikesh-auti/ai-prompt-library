const {
  emptyExecutionRequestSchema,
  executionQuerySchema,
} = require("../validators/playgroundValidator");

describe("playground execution query validator", () => {
  test("normalizes filters and applies paginated defaults", () => {
    expect(
      executionQuerySchema.parse({
        search: "  launch ",
        provider: "google-gemini",
        model: " gemini-3.8-flash ",
        status: "succeeded",
        dateFrom: "2026-03-01",
        dateTo: "2026-03-31",
        page: "2",
        limit: "25",
      }),
    ).toEqual({
      search: "launch",
      provider: "google-gemini",
      model: "gemini-3.8-flash",
      status: "succeeded",
      dateFrom: "2026-03-01",
      dateTo: "2026-03-31",
      page: 2,
      limit: 25,
    });
    expect(executionQuerySchema.parse({})).toEqual({
      page: 1,
      limit: 20,
    });
  });

  test("rejects unsupported filters, invalid dates, and out-of-range pagination", () => {
    for (const query of [
      { provider: "unknown" },
      { status: "pending" },
      { dateFrom: "2026-02-30" },
      { dateFrom: "2026-03-02", dateTo: "2026-03-01" },
      { page: "0" },
      { limit: "101" },
      { owner: "507f1f77bcf86cd799439012" },
    ]) {
      expect(executionQuerySchema.safeParse(query).success).toBe(false);
    }
  });

  test("accepts empty retry/delete bodies and rejects unexpected fields", () => {
    expect(emptyExecutionRequestSchema.parse(undefined)).toEqual({});
    expect(emptyExecutionRequestSchema.safeParse({}).success).toBe(true);
    expect(
      emptyExecutionRequestSchema.safeParse({
        owner: "507f1f77bcf86cd799439012",
      }).success,
    ).toBe(false);
  });
});
