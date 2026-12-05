// Budget math. Money is always whole cents.
export const c = (v) => Math.round((parseFloat(String(v).replace(/[$,]/g, "")) || 0) * 100);
export const fmt = (n) => (n < 0 ? "-" : "") + "$" + (Math.abs(n) / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const dol = (n) => (n / 100).toFixed(2);
export const uid = () => Math.random().toString(36).slice(2, 10);

export const GROUPS = { FM: "Fixed Monthly Expenses", VM: "Variable Monthly Expenses", FS: "Fixed Sinking Funds", VS: "Variable Sinking Funds" };
export const GROUP_HELP = { FM: "Bills with a set amount and due date.", VM: "Everyday spending that changes.", FS: "Saving toward a known goal.", VS: "Saving for things that come up." };
export const SCHED = { weekly: { label: "Every week", ppy: 52 }, biweekly: { label: "Every two weeks", ppy: 26 }, semimonthly: { label: "Twice a month (1st & 15th)", ppy: 24 }, monthly: { label: "Once a month", ppy: 12 } };
export const FREQ = { monthly: { label: "Monthly", per: 12 }, quarterly: { label: "Quarterly", per: 4 }, semiannual: { label: "Twice a year", per: 2 }, annual: { label: "Once a year", per: 1 } };
export const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const ICONS = ["🏠", "🧾", "⚡", "💧", "🚗", "🛡️", "📺", "📱", "🛒", "⛽", "🍽️", "🧴", "🎉", "✈️", "✂️", "👕", "🎄", "🎂", "🎁", "🎒", "💆", "🎭", "🏕️", "🩺", "🔧", "🐾", "📚", "💰", "🎅", "🤶", "⛄", "❄️", "🕎", "🪔", "🌙", "☪️", "🕌", "🧧", "🏮", "🐉", "🎆", "🎇", "🥮", "🎑", "🎎", "🎏", "🐰", "🥚", "✝️", "🐣", "🍀", "☘️", "💘", "💝", "🌹", "🎃", "👻", "🦃", "🍂", "🥧", "🇺🇸", "🎗️", "🪅", "🌮", "💀", "🕯️", "✡️", "🍯", "🍎", "🫓", "🌸", "🎋", "🎐", "🪁", "🌈", "🎊", "🥂", "🍾", "🎈", "🎀", "🪩", "👰", "💍", "🎓", "🍼", "👶", "🌺", "🥁", "🐑", "🌕", "🔥", "🪷", "🛕", "⛪", "🕍", "🎵"];
export const ord = (d) => d + (["th", "st", "nd", "rd"][d % 100 > 10 && d % 100 < 14 ? 0 : d % 10] || "th");

// [group, icon, name, amount, freq, dueDay, dueMonth]
const DEFAULT_ROWS = [
  ["FM", "🏠", "Mortgage/Rent", 1500, "monthly", 1], ["FM", "🧾", "Property Taxes", 1800, "semiannual", 15, 6], ["FM", "🛡️", "Home Insurance", 1200, "annual", 1, 10],
  ["FM", "💧", "Water, Sewer & Trash", 90, "quarterly", 15, 1], ["FM", "⚡", "Electric & Gas", 180, "monthly", 15], ["FM", "🚗", "Auto Insurance", 900, "semiannual", 1, 4],
  ["FM", "📱", "Phone & Internet", 120, "monthly", 10], ["FM", "📺", "Subscriptions", 40, "monthly", 28],
  ["VM", "🛒", "Groceries", 600], ["VM", "⛽", "Gas/Fuel", 200], ["VM", "🍽️", "Dining Out", 150], ["VM", "🧴", "Household", 100], ["VM", "🎉", "Fun Money", 75],
  ["FS", "✈️", "Vacation", 2000], ["FS", "👕", "Clothes", 400], ["FS", "🎄", "Holidays", 800], ["FS", "🎂", "Birthdays", 300], ["FS", "🎒", "Back to School", 300],
  ["VS", "💆", "Treat Yourself", 300], ["VS", "🩺", "Medical", 1000], ["VS", "🔧", "Home Repairs", 1000], ["VS", "🚗", "Auto Repairs", 1000], ["VS", "💰", "Emergency Fund", 3000],
];
export const DEFAULTS = DEFAULT_ROWS.map(([group, icon, name, need, freq, dueDay, dueMonth]) => ({
  group, icon, name, need: c(need), freq: freq || "monthly", dueDay: dueDay || 0, dueMonth: dueMonth || 0, saveOver: 0,
}));

// ----- dates -----
export const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const D = (s) => new Date(s + "T12:00:00");
export const addDays = (s, n) => { const d = D(s); d.setDate(d.getDate() + n); return iso(d); };
const lastDay = (y, m) => new Date(y, m + 1, 0).getDate();
export function periodEnd(start, sched) {
  const d = D(start), y = d.getFullYear(), m = d.getMonth(), day = d.getDate();
  if (sched === "weekly") return addDays(start, 6);
  if (sched === "biweekly") return addDays(start, 13);
  if (sched === "semimonthly") return day < 16 ? iso(new Date(y, m, 15, 12)) : iso(new Date(y, m, lastDay(y, m), 12));
  return iso(new Date(y, m + 1, day - 1, 12));
}
export const fmtD = (s) => { if (!s) return ""; const [, m, d] = s.split("-"); return `${+m}/${+d}`; };
export const label = (p) => `${fmtD(p.start)} – ${fmtD(p.end)}` + (p.end.slice(0, 4) === String(new Date().getFullYear()) ? "" : `/${p.end.slice(0, 4)}`);

// ----- envelopes -----
export const sink = (e) => e.group[1] === "S";
export function suggest(e, sched) {
  if (sink(e)) return 0;
  const ppy = SCHED[sched]?.ppy || 26;
  const perMonth = Math.max(1, Math.floor(ppy / 12));
  if (e.group === "VM") return Math.round(e.need / perMonth);
  if (e.saveOver) return Math.round(e.need / e.saveOver);
  const between = e.freq === "monthly" ? perMonth : Math.round(ppy / FREQ[e.freq].per);
  return Math.round(e.need / between);
}
// Every due date of a non-monthly bill. Uses saved dates, else spaces them evenly from the first one.
export function duesOf(e, freq = e.freq) {
  const n = FREQ[freq]?.per || 1;
  if (freq === "monthly") return [];
  if (e.dues && e.dues.length === n) return e.dues;
  const m0 = e.dues?.[0]?.m || e.dueMonth || 1, d0 = e.dues?.[0]?.d || e.dueDay || 1;
  return Array.from({ length: n }, (_, i) => ({ m: ((m0 - 1 + i * (12 / n)) % 12) + 1, d: d0 }));
}
export function dueText(e) {
  if (e.group !== "FM") return "";
  if (e.freq === "monthly") return e.dueDay ? `Monthly · ${ord(e.dueDay)}` : "";
  if (!e.dueDay && !e.dues) return "";
  return duesOf(e).map((x) => `${MONTHS[x.m - 1]} ${x.d}`).join(" · ");
}
export function needLabel(e) {
  if (e.group === "VM") return fmt(e.need) + "/mo";
  if (e.group === "FM") return fmt(e.need) + (e.freq === "monthly" ? "/mo" : " " + FREQ[e.freq].label.toLowerCase());
  return fmt(e.need);
}

// ----- money in a period. D = data from budget.load -----
export const txOf = (D, p) => D.transactions.filter((t) => t.periodId === p._id);
export const spent = (D, p, id) => txOf(D, p).filter((t) => t.env === id && !t.to).reduce((s, t) => s + t.cents, 0);
export const bal = (D, p, id) => (p.open[id] || 0) + (p.alloc[id] || 0) + spent(D, p, id);
export const income = (p) => p.incomes.filter((i) => i.received).reduce((s, i) => s + i.cents, 0);
export const budgeted = (D, p) => D.envelopes.reduce((s, e) => s + (p.alloc[e._id] || 0), 0);
export const remain = (D, p) => (p.carry || 0) + income(p) - budgeted(D, p);
export const envTotal = (D, p) => D.envelopes.reduce((s, e) => s + bal(D, p, e._id), 0);
export function acctBal(D, p, a) {
  let b = p.acctOpen[a] || 0;
  p.incomes.forEach((i) => { if (i.received && i.account === a) b += i.cents; });
  txOf(D, p).forEach((t) => {
    if (t.to) { if (t.account === a) b -= t.cents; if (t.to === a) b += t.cents; }
    else if (t.account === a) b += t.cents;
  });
  return b;
}
export const acctTotal = (D, p) => D.accounts.reduce((s, a) => s + acctBal(D, p, a._id), 0);

// ----- envelope guessing for transactions -----
export const ruleKey = (v) => String(v).toUpperCase().replace(/[^A-Z ]/g, " ").trim().split(/\s+/).slice(0, 2).join(" ");
const BUILTIN = [
  ["KROGER|COSTCO|MEIJER|WALMART|ALDI|SAFEWAY|PUBLIX|WEGMANS|HEB|TRADER JOE|WHOLE FOODS", "grocer"],
  ["DOORDASH|UBER EATS|GRUBHUB|TACO BELL|MCDONALD|TIM HORTON|STARBUCKS|CHIPOTLE|WENDY|SUBWAY", "dining|meal|restaurant"],
  ["SPEEDWAY|SHELL|EXXON|CHEVRON|MARATHON|SUNOCO|CIRCLE K|WAWA", "fuel|^gas"],
  ["GEICO|PROGRESSIVE|STATE FARM|ALLSTATE", "auto ins"],
  ["CVS|WALGREENS|DENTAL|PHARM|CLINIC|HOSPITAL", "medical"],
  ["NETFLIX|SPOTIFY|HULU|DISNEY|APPLE.COM|YOUTUBE", "subscri"],
];
export function guess(D, vendor) {
  const k = ruleKey(vendor);
  if (D.rules[k] && D.envelopes.some((e) => e._id === D.rules[k])) return D.rules[k];
  const V = String(vendor).toUpperCase();
  for (const [re, name] of BUILTIN) if (new RegExp(re).test(V)) {
    const e = D.envelopes.find((e) => new RegExp(name, "i").test(e.name));
    if (e) return e._id;
  }
  return "";
}

// ----- CSV -----
export function parseCSV(text) {
  const rows = []; let r = [], f = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += ch; }
    else if (ch === '"') q = true; else if (ch === ",") { r.push(f); f = ""; }
    else if (ch === "\n") { r.push(f); rows.push(r); r = []; f = ""; } else if (ch !== "\r") f += ch;
  }
  if (f || r.length) { r.push(f); rows.push(r); }
  return rows.filter((r) => r.some((x) => x.trim()));
}
export function toISO(d) {
  d = d.trim();
  const m = d.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/);
  if (m) { const y = m[3].length === 2 ? "20" + m[3] : m[3]; return `${y}-${m[1].padStart(2, "0")}-${m[2].padStart(2, "0")}`; }
  return d.slice(0, 10);
}
