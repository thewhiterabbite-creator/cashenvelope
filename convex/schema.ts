import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

// All money is stored in whole cents.
const income = v.object({
  id: v.string(), source: v.string(), cents: v.number(),
  received: v.boolean(), date: v.string(), account: v.string(), // account = accounts _id
  cleared: v.optional(v.boolean()), // checked off while reconciling
});

export default defineSchema({
  users: defineTable({ createdAt: v.number() }),
  profiles: defineTable({ userId: v.id("users"), name: v.string(), sched: v.string(), cur: v.optional(v.id("periods")) })
    .index("by_user", ["userId"]),
  accounts: defineTable({ userId: v.id("users"), name: v.string(), order: v.number() })
    .index("by_user", ["userId"]),
  envelopes: defineTable({
    userId: v.id("users"), group: v.string(), icon: v.string(), name: v.string(),
    need: v.number(), freq: v.string(), dueDay: v.number(), dueMonth: v.number(), saveOver: v.number(), order: v.number(),
    dues: v.optional(v.array(v.object({ m: v.number(), d: v.number() }))), // every due date (month 1-12, day) for non-monthly bills
  }).index("by_user", ["userId"]),
  periods: defineTable({
    userId: v.id("users"), start: v.string(), end: v.string(), closed: v.boolean(),
    open: v.record(v.string(), v.number()),     // envelope _id -> cents carried in
    alloc: v.record(v.string(), v.number()),    // envelope _id -> cents budgeted
    acctOpen: v.record(v.string(), v.number()), // account _id -> cents at start
    bank: v.record(v.string(), v.number()),     // account _id -> what the bank says
    carry: v.number(),                          // not-yet-budgeted carried in
    incomes: v.array(income),
  }).index("by_user", ["userId"]),
  transactions: defineTable({
    userId: v.id("users"), periodId: v.id("periods"), date: v.string(), vendor: v.string(),
    env: v.string(), cents: v.number(), account: v.string(), to: v.optional(v.string()),
    cleared: v.optional(v.array(v.string())), // account ids this line is checked off in (a transfer touches two)
  }).index("by_user", ["userId"]).index("by_period", ["periodId"]),
  rules: defineTable({ userId: v.id("users"), key: v.string(), env: v.string() })
    .index("by_user_key", ["userId", "key"]),
});
