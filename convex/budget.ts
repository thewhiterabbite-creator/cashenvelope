import { v, ConvexError } from "convex/values";
import { query, mutation, QueryCtx, MutationCtx } from "./_generated/server";
import { getAuthUserId } from "@convex-dev/auth/server";
import { Id, TableNames } from "./_generated/dataModel";

async function me(ctx: QueryCtx | MutationCtx) {
  const userId = await getAuthUserId(ctx);
  if (!userId) throw new ConvexError("Not signed in");
  return userId;
}
// Load a document and make sure it belongs to the signed-in user.
async function own<T extends TableNames>(ctx: MutationCtx, userId: Id<"users">, id: Id<T>) {
  const doc: any = await ctx.db.get(id);
  if (!doc || doc.userId !== userId) throw new ConvexError("Not found");
  return doc;
}
async function byUser(ctx: QueryCtx, table: "accounts" | "envelopes" | "periods" | "transactions", userId: Id<"users">) {
  return await ctx.db.query(table).withIndex("by_user", (q) => q.eq("userId", userId)).collect();
}

const incomeV = v.object({
  id: v.string(), source: v.string(), cents: v.number(),
  received: v.boolean(), date: v.string(), account: v.string(), cleared: v.optional(v.boolean()),
});
const envelopeFields = {
  group: v.string(), icon: v.string(), name: v.string(), need: v.number(),
  freq: v.string(), dueDay: v.number(), dueMonth: v.number(), saveOver: v.number(),
  dues: v.optional(v.array(v.object({ m: v.number(), d: v.number() }))),
};

// ---------- everything the app shows, in one subscription ----------
export const load = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return null;
    const profile = await ctx.db.query("profiles").withIndex("by_user", (q) => q.eq("userId", userId)).unique();
    if (!profile) return { profile: null };
    const rules = await ctx.db.query("rules").withIndex("by_user_key", (q) => q.eq("userId", userId)).collect();
    return {
      profile,
      accounts: (await byUser(ctx, "accounts", userId)).sort((a, b) => a.order - b.order),
      envelopes: (await byUser(ctx, "envelopes", userId)).sort((a, b) => a.order - b.order),
      periods: (await byUser(ctx, "periods", userId)).sort((a, b) => a.start.localeCompare(b.start)),
      transactions: await byUser(ctx, "transactions", userId),
      rules: Object.fromEntries(rules.map((r) => [r.key, r.env])),
    };
  },
});

// ---------- first-time setup ----------
export const setup = mutation({
  args: {
    name: v.string(), sched: v.string(), start: v.string(), end: v.string(),
    accounts: v.array(v.object({ name: v.string(), cents: v.number() })),
    envelopes: v.array(v.object(envelopeFields)),
    incomeCents: v.number(),
  },
  handler: async (ctx, a) => {
    const userId = await me(ctx);
    if (await ctx.db.query("profiles").withIndex("by_user", (q) => q.eq("userId", userId)).unique())
      throw new ConvexError("Already set up");
    const acctOpen: Record<string, number> = {};
    let firstAcct = "";
    for (const [i, acc] of a.accounts.entries()) {
      const id = await ctx.db.insert("accounts", { userId, name: acc.name, order: i });
      acctOpen[id] = acc.cents;
      if (!firstAcct) firstAcct = id;
    }
    for (const [i, e] of a.envelopes.entries()) await ctx.db.insert("envelopes", { userId, ...e, order: i });
    const startCash = a.accounts.reduce((s, x) => s + x.cents, 0);
    const pid = await ctx.db.insert("periods", {
      userId, start: a.start, end: a.end, closed: false, open: {}, alloc: {}, acctOpen, bank: {}, carry: startCash,
      incomes: [{ id: crypto.randomUUID(), source: "Paycheck", cents: a.incomeCents, received: a.incomeCents > 0, date: a.start, account: firstAcct }],
    });
    await ctx.db.insert("profiles", { userId, name: a.name, sched: a.sched, cur: pid });
  },
});

export const updateProfile = mutation({
  args: { name: v.optional(v.string()), sched: v.optional(v.string()), cur: v.optional(v.id("periods")) },
  handler: async (ctx, a) => {
    const userId = await me(ctx);
    const p = await ctx.db.query("profiles").withIndex("by_user", (q) => q.eq("userId", userId)).unique();
    if (!p) throw new ConvexError("No profile");
    if (a.cur) await own(ctx, userId, a.cur);
    const patch: any = {};
    for (const k of ["name", "sched", "cur"] as const) if (a[k] !== undefined) patch[k] = a[k];
    await ctx.db.patch(p._id, patch);
  },
});

// ---------- accounts ----------
export const addAccount = mutation({
  args: { name: v.string(), cents: v.number(), periodId: v.id("periods") },
  handler: async (ctx, a) => {
    const userId = await me(ctx);
    const per = await own(ctx, userId, a.periodId);
    const count = (await byUser(ctx, "accounts", userId)).length;
    const id = await ctx.db.insert("accounts", { userId, name: a.name, order: count });
    await ctx.db.patch(per._id, { acctOpen: { ...per.acctOpen, [id]: a.cents }, carry: per.carry + a.cents });
  },
});
export const renameAccount = mutation({
  args: { id: v.id("accounts"), name: v.string() },
  handler: async (ctx, a) => { const userId = await me(ctx); await own(ctx, userId, a.id); await ctx.db.patch(a.id, { name: a.name }); },
});
export const deleteAccount = mutation({
  args: { id: v.id("accounts") },
  handler: async (ctx, a) => { const userId = await me(ctx); await own(ctx, userId, a.id); await ctx.db.delete(a.id); },
});

// ---------- envelopes ----------
export const saveEnvelope = mutation({
  args: { id: v.optional(v.id("envelopes")), periodId: v.optional(v.id("periods")), alloc: v.optional(v.number()), ...envelopeFields },
  handler: async (ctx, { id, periodId, alloc, ...fields }) => {
    const userId = await me(ctx);
    if (id) { await own(ctx, userId, id); await ctx.db.patch(id, fields); return id; }
    const count = (await byUser(ctx, "envelopes", userId)).length;
    const newId = await ctx.db.insert("envelopes", { userId, ...fields, order: count });
    if (periodId && alloc) {
      const per = await own(ctx, userId, periodId);
      if (!per.closed) await ctx.db.patch(periodId, { alloc: { ...per.alloc, [newId]: alloc } });
    }
    return newId;
  },
});
export const reorderEnvelopes = mutation({
  args: { ids: v.array(v.id("envelopes")) },
  handler: async (ctx, a) => {
    const userId = await me(ctx);
    for (const [i, id] of a.ids.entries()) { const d = await own(ctx, userId, id); if (d.order !== i) await ctx.db.patch(id, { order: i }); }
  },
});
export const deleteEnvelope = mutation({
  args: { id: v.id("envelopes") },
  handler: async (ctx, a) => { const userId = await me(ctx); await own(ctx, userId, a.id); await ctx.db.delete(a.id); },
});

// ---------- the pay period ----------
export const setAlloc = mutation({
  args: { periodId: v.id("periods"), env: v.string(), cents: v.number() },
  handler: async (ctx, a) => {
    const userId = await me(ctx);
    const per = await own(ctx, userId, a.periodId);
    if (per.closed) throw new ConvexError("Period is closed");
    await ctx.db.patch(a.periodId, { alloc: { ...per.alloc, [a.env]: a.cents } });
  },
});
export const setIncomes = mutation({
  args: { periodId: v.id("periods"), incomes: v.array(incomeV) },
  handler: async (ctx, a) => {
    const userId = await me(ctx);
    const per = await own(ctx, userId, a.periodId);
    if (per.closed) throw new ConvexError("Period is closed");
    await ctx.db.patch(a.periodId, { incomes: a.incomes });
  },
});
export const setBank = mutation({
  args: { periodId: v.id("periods"), account: v.string(), cents: v.optional(v.number()) },
  handler: async (ctx, a) => {
    const userId = await me(ctx);
    const per = await own(ctx, userId, a.periodId);
    const bank = { ...per.bank };
    if (a.cents === undefined) delete bank[a.account]; else bank[a.account] = a.cents;
    await ctx.db.patch(a.periodId, { bank });
  },
});
export const closePeriod = mutation({
  args: {
    periodId: v.id("periods"), start: v.string(), end: v.string(),
    open: v.record(v.string(), v.number()), alloc: v.record(v.string(), v.number()),
    acctOpen: v.record(v.string(), v.number()), carry: v.number(), incomes: v.array(incomeV),
  },
  handler: async (ctx, { periodId, ...next }) => {
    const userId = await me(ctx);
    const per = await own(ctx, userId, periodId);
    if (per.closed) throw new ConvexError("Already closed");
    await ctx.db.patch(periodId, { closed: true });
    const id = await ctx.db.insert("periods", { userId, ...next, closed: false, bank: {} });
    const prof = await ctx.db.query("profiles").withIndex("by_user", (q) => q.eq("userId", userId)).unique();
    if (prof) await ctx.db.patch(prof._id, { cur: id });
  },
});
export const undoClose = mutation({
  args: { periodId: v.id("periods") }, // the newest (open) period, to remove
  handler: async (ctx, a) => {
    const userId = await me(ctx);
    const last = await own(ctx, userId, a.periodId);
    const all = (await byUser(ctx, "periods", userId)).sort((x, y) => x.start.localeCompare(y.start));
    if (all[all.length - 1]._id !== last._id || all.length < 2) throw new ConvexError("Can only undo the latest close");
    const txs = await ctx.db.query("transactions").withIndex("by_period", (q) => q.eq("periodId", last._id)).first();
    if (txs) throw new ConvexError("The new period already has transactions");
    const prev = all[all.length - 2];
    await ctx.db.delete(last._id);
    await ctx.db.patch(prev._id, { closed: false });
    const prof = await ctx.db.query("profiles").withIndex("by_user", (q) => q.eq("userId", userId)).unique();
    if (prof) await ctx.db.patch(prof._id, { cur: prev._id });
  },
});

// ---------- transactions ----------
const txV = v.object({ date: v.string(), vendor: v.string(), env: v.string(), cents: v.number(), account: v.string(), to: v.optional(v.string()) });
export const addTransactions = mutation({
  args: { periodId: v.id("periods"), items: v.array(txV) },
  handler: async (ctx, a) => {
    const userId = await me(ctx);
    const per = await own(ctx, userId, a.periodId);
    if (per.closed) throw new ConvexError("Period is closed");
    for (const t of a.items) await ctx.db.insert("transactions", { userId, periodId: a.periodId, ...t });
  },
});
export const assign = mutation({
  args: { id: v.id("transactions"), env: v.string(), ruleKey: v.optional(v.string()) },
  handler: async (ctx, a) => {
    const userId = await me(ctx);
    await own(ctx, userId, a.id);
    await ctx.db.patch(a.id, { env: a.env });
    if (a.ruleKey && a.env) await setRuleIn(ctx, userId, a.ruleKey, a.env);
  },
});
export const setRule = mutation({
  args: { key: v.string(), env: v.string() },
  handler: async (ctx, a) => setRuleIn(ctx, await me(ctx), a.key, a.env),
});
async function setRuleIn(ctx: MutationCtx, userId: Id<"users">, key: string, env: string) {
  const r = await ctx.db.query("rules").withIndex("by_user_key", (q) => q.eq("userId", userId).eq("key", key)).unique();
  if (r) await ctx.db.patch(r._id, { env }); else await ctx.db.insert("rules", { userId, key, env });
}
export const editTransaction = mutation({
  args: { id: v.id("transactions"), date: v.string(), vendor: v.string(), env: v.string(), cents: v.number(), account: v.string(), to: v.optional(v.string()) },
  handler: async (ctx, { id, ...f }) => {
    const userId = await me(ctx);
    const t = await own(ctx, userId, id);
    const per = await ctx.db.get(t.periodId);
    if (per?.closed) throw new ConvexError("That pay period is closed");
    const patch: any = { date: f.date, vendor: f.vendor, env: f.env, cents: f.cents, account: f.account };
    if (t.to) patch.to = f.to;
    // a changed amount or account no longer matches a statement check-off
    if (f.cents !== t.cents || f.account !== t.account || (t.to && f.to !== t.to)) patch.cleared = [];
    await ctx.db.patch(id, patch);
  },
});
export const setCleared = mutation({
  args: { id: v.id("transactions"), account: v.string(), on: v.boolean() },
  handler: async (ctx, a) => {
    const userId = await me(ctx);
    const t = await own(ctx, userId, a.id);
    const set = new Set<string>(t.cleared || []);
    if (a.on) set.add(a.account); else set.delete(a.account);
    await ctx.db.patch(a.id, { cleared: [...set] });
  },
});
export const deleteTransaction = mutation({
  args: { id: v.id("transactions") },
  handler: async (ctx, a) => { const userId = await me(ctx); await own(ctx, userId, a.id); await ctx.db.delete(a.id); },
});

// ---------- erase everything (start over) ----------
export const eraseAll = mutation({
  args: {},
  handler: async (ctx) => {
    const userId = await me(ctx);
    for (const t of ["accounts", "envelopes", "periods", "transactions"] as const)
      for (const d of await byUser(ctx, t, userId)) await ctx.db.delete(d._id);
    for (const r of await ctx.db.query("rules").withIndex("by_user_key", (q) => q.eq("userId", userId)).collect()) await ctx.db.delete(r._id);
    const p = await ctx.db.query("profiles").withIndex("by_user", (q) => q.eq("userId", userId)).unique();
    if (p) await ctx.db.delete(p._id);
  },
});
