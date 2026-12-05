const { z } = require("zod");

const variableName = z.string().regex(/^[A-Za-z_][A-Za-z0-9_]*$/);
const executionSchema = z
  .object({
    promptId: z.string().regex(/^[a-f\d]{24}$/i, "Prompt ID is invalid"),
    variableValues: z
      .record(variableName, z.string().max(1000))
      .default({})
      .refine(
        (values) => Object.keys(values).length <= 50,
        "Cannot provide more than 50 variable values",
      ),
    input: z.string().max(10000).default(""),
    provider: z
      .enum(["openai", "google-gemini", "anthropic"])
      .nullable()
      .optional(),
    model: z.string().trim().max(100).optional(),
    temperature: z.number().min(0).max(2).nullable().optional(),
  })
  .strict();

const executionQuerySchema = z
  .object({
    search: z.string().trim().max(200).optional(),
    provider: z.enum(["openai", "google-gemini", "anthropic"]).optional(),
    model: z.string().trim().max(100).optional(),
    status: z.enum(["succeeded", "failed", "unavailable"]).optional(),
    dateFrom: z.string().date().optional(),
    dateTo: z.string().date().optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  })
  .strict()
  .refine(
    ({ dateFrom, dateTo }) =>
      !dateFrom || !dateTo || dateFrom <= dateTo,
    {
      message: "Start date must not be after end date",
      path: ["dateFrom"],
    },
  );

const emptyExecutionRequestSchema = z
  .object({})
  .strict()
  .optional()
  .default({});

module.exports = {
  emptyExecutionRequestSchema,
  executionSchema,
  executionQuerySchema,
};
