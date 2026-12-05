import { v, ConvexError } from "convex/values";
import { internalMutation } from "./_generated/server";

export const createUserPassword = internalMutation({
  args: { method: v.object({ name: v.string(), profile: v.any() }) },
  returns: v.id("users"),
  handler: async (ctx) => {
    // Private app: only one account may ever exist. Every later sign-up is refused.
    if (await ctx.db.query("users").first()) throw new ConvexError("Sign-ups are closed.");
    return await ctx.db.insert("users", { createdAt: Date.now() });
  },
});
