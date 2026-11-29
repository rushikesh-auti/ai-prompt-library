const { z } = require("zod");
const { CATEGORIES } = require("./promptValidator");

const id = z.string().regex(/^[a-f\d]{24}$/i, "ID is invalid");
const exploreQuerySchema = z
  .object({
    search: z.string().trim().max(200).optional(),
    category: z.enum(CATEGORIES).optional(),
    tag: z.string().trim().min(1).max(50).optional(),
    sort: z.enum(["newest", "likes", "copies"]).default("newest"),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(12),
  })
  .strict();
const communityCreatorQuerySchema = exploreQuerySchema.omit({ sort: true }).extend({
  sort: z.enum(["newest"]).default("newest"),
});
const commentSchema = z
  .object({ content: z.string().trim().min(1).max(2000) })
  .strict();
const interactionSchema = z.object({ enabled: z.boolean() }).strict();
const ratingSchema = z.object({ rating: z.number().int().min(1).max(5) }).strict();
const reportSchema = z
  .object({
    reason: z.enum(["spam", "inappropriate", "copyright", "misleading", "other"]),
    details: z.string().trim().max(1000).default(""),
  })
  .strict();
const interactionQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
});

module.exports = {
  id,
  exploreQuerySchema,
  communityCreatorQuerySchema,
  commentSchema,
  interactionSchema,
  ratingSchema,
  reportSchema,
  interactionQuerySchema,
};
