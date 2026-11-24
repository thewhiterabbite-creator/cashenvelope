import { v } from "convex/values";
import { internalMutation } from "./_generated/server";

export const createUserPassword = internalMutation({
  args: { method: v.object({ name: v.string(), profile: v.any() }) },
  returns: v.id("users"),
  handler: async (ctx) => {
    return await ctx.db.insert("users", { createdAt: Date.now() });
  },
});
