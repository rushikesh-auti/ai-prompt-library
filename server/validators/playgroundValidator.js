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

module.exports = { executionSchema };
