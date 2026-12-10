const { z } = require("zod");

const variableName = z.string().regex(/^[A-Za-z_][A-Za-z0-9_]*$/);
const executionProvider = z.enum([
  "openai",
  "google-gemini",
  "anthropic",
  "ollama",
]);
const comparisonModelId = z
  .string()
  .trim()
  .min(1)
  .max(100)
  .regex(/^[A-Za-z0-9][A-Za-z0-9._:/-]*$/, "Model ID is invalid")
  .refine(
    (value) => !/^[A-Za-z][A-Za-z\d+.-]*:\/\//i.test(value),
    "Model ID cannot be a URL",
  );
const comparisonModelSchema = z
  .object({
    provider: z.enum(["google-gemini", "ollama"]),
    model: comparisonModelId,
  })
  .strict();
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
    provider: executionProvider.nullable().optional(),
    model: z.string().trim().max(100).optional(),
    temperature: z.number().min(0).max(2).nullable().optional(),
  })
  .strict();

const comparisonSchema = z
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
    temperature: z.number().min(0).max(2).nullable().optional(),
    models: z.array(comparisonModelSchema).min(2).max(4),
  })
  .strict()
  .refine(
    ({ models }) =>
      new Set(models.map(({ provider, model }) => `${provider}\u0000${model}`))
        .size === models.length,
    {
      message: "Selected models must be unique",
      path: ["models"],
    },
  );

const executionQuerySchema = z
  .object({
    search: z.string().trim().max(200).optional(),
    provider: executionProvider.optional(),
    model: z.string().trim().max(100).optional(),
    status: z
      .enum([
        "succeeded",
        "failed",
        "unavailable",
        "completed",
        "partial",
      ])
      .optional(),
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
  comparisonSchema,
  executionQuerySchema,
};
