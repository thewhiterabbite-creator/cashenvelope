import { useState, useEffect, useRef } from "react";
import { useQuery, useMutation, useConvexAuth, useConvex } from "convex/react";
import { useAuthActions } from "@convex-dev/auth/react";
import { useSignInWithUsernamePassword, useSignUpWithUsernamePassword } from "@convex-dev/auth/methods/username-password/react";
import { api } from "../convex/_generated/api";
import * as L from "./logic";
const { c, fmt, dol, GROUPS, GROUP_HELP, SCHED, FREQ, MONTHS, ICONS, ord } = L;

const FEEDBACK_URL = ""; // paste a feedback form link here to show a "Send feedback" button

export default function App() {
  const { isLoading, isAuthenticated } = useConvexAuth();
  if (isLoading) return <Center>Loading…</Center>;
  if (!isAuthenticated) return <AuthScreen />;
  return <Signed />;
}
const Center = ({ children }) => <div className="welcome card" style={{ textAlign: "center" }}>{children}</div>;

// ================= sign in / sign up =================
const ERR = {
  INVALID_CREDENTIALS: "That email and password don't match.", USER_NOT_FOUND: "That email and password don't match.",
  USERNAME_TAKEN: "There's already an account with that email. Try signing in.", RATE_LIMITED: "Too many tries. Wait a minute and try again.",
};
function AuthScreen() {
  const [mode, setMode] = useState("signIn"); // private app: sign-ups are closed
  const [email, setEmail] = useState(""), [pw, setPw] = useState(""), [err, setErr] = useState("");
  const si = useSignInWithUsernamePassword(api.auth), su = useSignUpWithUsernamePassword(api.auth);
  const pending = si.pending || su.pending;
  async function submit(e) {
    e.preventDefault(); setErr("");
    const creds = { username: email.trim().toLowerCase(), password: pw };
    const r = mode === "signUp" ? await su.signUp(creds) : await si.signIn(creds);
    if (r.status !== "complete") {
      const code = r.userError?.error;
      setErr(ERR[code] || (code && /PASSWORD/.test(code) ? "Choose a longer password (at least 8 characters)." : "Something went wrong. Try again."));
    }
  }
  return (
    <>
      <header><h1>Envelopes</h1></header>
      <form className="welcome card" onSubmit={submit}>
        <h2>{mode === "signUp" ? "Create your account" : "Welcome back"}</h2>
        <p className="note">Cash envelope budgeting, one paycheck at a time. Your budget is saved to your account, so it's on every device you sign in on.</p>
        <div className="field"><label htmlFor="username">Email</label>
          <input id="username" name="username" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} disabled={pending} /></div>
        <div className="field"><label htmlFor="password">Password</label>
          <input id="password" name="password" type="password" required minLength={8} autoComplete={mode === "signUp" ? "new-password" : "current-password"} value={pw} onChange={(e) => setPw(e.target.value)} disabled={pending} /></div>
        {err && <p className="neg">{err}</p>}
        <div className="row"><button className="b gold" disabled={pending}>{mode === "signUp" ? "Create account" : "Sign in"}</button><span className="sp" />
          {import.meta.env.DEV && <button type="button" className="g" onClick={() => setMode(mode === "signUp" ? "signIn" : "signUp")}>(test copy only) {mode === "signUp" ? "Sign in" : "Create account"}</button>}</div>
      </form>
    </>
  );
}

// ================= signed-in app =================
function Signed() {
  const D = useQuery(api.budget.load);
  if (D === undefined) return <Center>Loading your budget…</Center>;
  if (!D || !D.profile) return <Onboarding />;
  return <Main D={D} />;
}

function Onboarding() {
  const setup = useMutation(api.budget.setup);
  const { signOut } = useAuthActions();
  const [step, setStep] = useState(0), [busy, setBusy] = useState(false);
  const [f, setF] = useState({ name: "", sched: "biweekly", start: L.iso(new Date()), income: "", useDefaults: true,
    accounts: [{ name: "Checking", bal: "" }, { name: "Savings", bal: "" }, { name: "Credit Card", bal: "" }, { name: "Cash", bal: "" }] });
  const set = (k, v) => setF({ ...f, [k]: v });
  const setAcct = (i, k, v) => set("accounts", f.accounts.map((a, j) => (j === i ? { ...a, [k]: v } : a)));
  async function finish() {
    setBusy(true);
    const accts = f.accounts.filter((a) => a.name.trim()).map((a) => ({ name: a.name.trim(), cents: c(a.bal) }));
    await setup({ name: f.name.trim(), sched: f.sched, start: f.start, end: L.periodEnd(f.start, f.sched),
      accounts: accts.length ? accts : [{ name: "Checking", cents: 0 }], envelopes: L.DEFAULTS, incomeCents: c(f.income) });
  }
  return (
    <>
      <header><h1>Envelopes</h1><button className="g" onClick={() => signOut()}>Sign out</button></header>
      <div className="welcome card">
        <div className="steps">{[0, 1, 2, 3].map((i) => <i key={i} className={i <= step ? "on" : ""} />)}</div>
        {step === 0 && <>
          <h2>Welcome to Envelopes</h2><p>Every dollar you earn gets a job, in an envelope.</p>
          <div className="field"><label>What should we call you?</label><input value={f.name} onChange={(e) => set("name", e.target.value)} placeholder="First name" /></div>
          <button className="b gold" onClick={() => setStep(1)}>Get started</button></>}
        {step === 1 && <>
          <h2>How often are you paid?</h2><p className="note">Your budget runs one pay period at a time, and every suggestion is based on this.</p>
          {Object.entries(SCHED).map(([k, v]) => <label key={k} className="row" style={{ margin: "8px 0" }}><input type="radio" checked={f.sched === k} onChange={() => set("sched", k)} /> {v.label}</label>)}
          <div className="field" style={{ marginTop: 12 }}><label>When does your current pay period start? (usually your last payday)</label><input type="date" value={f.start} onChange={(e) => set("start", e.target.value)} /></div>
          <div className="row"><button className="g" onClick={() => setStep(0)}>Back</button><button className="b gold" onClick={() => setStep(2)}>Next</button></div></>}
        {step === 2 && <>
          <h2>Your accounts</h2><p className="note">Where your money lives today. Enter what each account holds right now. For a credit card, enter what you owe as a negative number (−250). Leave blank for $0.</p>
          {f.accounts.map((a, i) => <div key={i} className="row" style={{ marginBottom: 8 }}>
            <input value={a.name} onChange={(e) => setAcct(i, "name", e.target.value)} style={{ flex: 1 }} />
            <input className="amt" placeholder="0.00" value={a.bal} onChange={(e) => setAcct(i, "bal", e.target.value)} />
            <button className="x" onClick={() => set("accounts", f.accounts.filter((_, j) => j !== i))}>×</button></div>)}
          <button className="g" onClick={() => set("accounts", [...f.accounts, { name: "", bal: "" }])}>+ Add account</button>
          <div className="row" style={{ marginTop: 16 }}><button className="g" onClick={() => setStep(1)}>Back</button><button className="b gold" onClick={() => setStep(3)}>Next</button></div></>}
        {step === 3 && <>
          <h2>Your envelopes</h2><p>You'll start with {L.DEFAULTS.length} common envelopes, such as rent, groceries, vacation and repairs. You can rename, change or delete any of them later.</p>
          <div className="field"><label>Your take-home pay this period (optional)</label><input className="amt" placeholder="0.00" value={f.income} onChange={(e) => set("income", e.target.value)} /></div>
          <p className="note">Money already in your accounts starts in <b>"not yet budgeted"</b>. You'll give it to envelopes on the Budget page.</p>
          <div className="row"><button className="g" onClick={() => setStep(2)}>Back</button><button className="b gold" disabled={busy} onClick={finish}>{busy ? "Setting up…" : "Start budgeting"}</button></div></>}
      </div>
    </>
  );
}

// An amount box that saves when you leave it.
function Amt({ cents, onSave, width, placeholder, disabled }) {
  const [v, setV] = useState(cents == null ? "" : dol(cents));
  useEffect(() => setV(cents == null ? "" : dol(cents)), [cents]);
  return <input className="amt" style={width ? { width } : undefined} value={v} placeholder={placeholder} disabled={disabled}
    onChange={(e) => setV(e.target.value)} onKeyDown={(e) => e.key === "Enter" && e.target.blur()}
    onBlur={() => { const n = v === "" ? null : c(v); if (n !== cents) onSave(n); }} />;
}
function Txt({ value, onSave, ...rest }) {
  const [v, setV] = useState(value);
  useEffect(() => setV(value), [value]);
  return <input {...rest} value={v} onChange={(e) => setV(e.target.value)} onKeyDown={(e) => e.key === "Enter" && e.target.blur()} onBlur={() => v !== value && onSave(v)} />;
}


// ---------- getting-started tutorial ----------
const TUTORIAL = [
  { t: "Welcome to your budget 👋", tab: "budget", b: <>You start with a full set of envelopes for the most common bills and savings goals. Think of it as a starter budget. Over the next few steps you'll make it yours, then give every dollar you have a job.</> },
  { t: "1. Look over your envelopes", tab: "setup", b: <>The <b>Envelopes</b> tab lists every envelope in four groups:<ul><li><b>Fixed Monthly:</b> bills with a set amount and due date</li><li><b>Variable Monthly:</b> everyday spending that changes</li><li><b>Fixed Sinking Funds:</b> saving toward a known goal</li><li><b>Variable Sinking Funds:</b> saving for things that come up</li></ul></> },
  { t: "2. Change an envelope", tab: "setup", task: "edit", todo: "Your turn: tap an envelope name, change something (like the amount or due date) and press Save.", b: <>Tap any envelope's name to open it. You can change its <b>name</b>, <b>icon</b>, <b>type</b> (which group it's in), <b>amount or goal</b>, how <b>often</b> the bill comes, and its <b>due date</b>. Press <b>Save</b> when you're done.<p className="note">Start with your biggest bills, like rent, so the suggestions match your real life.</p></> },
  { t: "3. Add or delete envelopes", tab: "setup", b: <>Don't have a bill, like property taxes? Open it and choose <b>Delete</b>.<br />Missing something, like pet care? Press <b>+ Envelope</b> beside the group it belongs in.</> },
  { t: "4. Check your accounts", tab: "accounts", b: <>The <b>Accounts</b> tab shows the money you have right now in every account, from what you entered at setup. If a number is off, or you forgot an account, fix it under <b>Settings → Accounts</b>.<p className="note">Credit cards show as negative while you owe on them.</p></> },
  { t: "5. Give your money to envelopes", tab: "budget", task: "alloc", todo: "Your turn: type an amount in one envelope's This period box, or press Fill $… on one.", b: <>On the <b>Budget</b> tab, all of your money starts in <b>Not yet budgeted</b>. Type an amount in each envelope's <b>This period</b> box to move money into it. Press <b>Fill $…</b> to put in the suggested amount, or <b>Top up</b> to fill a savings goal.<p className="note">Start with bills due soonest, then everyday spending, then savings.</p></> },
  { t: "6. Get to $0.00", tab: "budget", b: <>Keep going until <b>Not yet budgeted</b> shows <b>$0.00</b>. That means every dollar has a job. If it turns red, you gave out more than you have. Lower an envelope until it's back to zero.<p>Press <b>💾 Save progress</b> anytime to save your work. (Everything also saves as you go.)</p></> },
  { t: "7. Close the period on payday, not before", tab: "budget", b: <>Your budget runs one <b>pay period</b> at a time. The dates are at the top of the screen.<p>Only press <b>Close period</b> (at the bottom of the Budget page) when the period is <b>over</b>: on your next payday, after every transaction is in.</p><p>Closing carries every envelope's balance into the next pay period and starts you fresh there. If you close too early, your spending lands in the wrong period.</p><p className="note">Closed by mistake? Press <b>Undo close</b> right away, before adding anything to the new period.</p><p>Reopen this tutorial anytime with the <b>Tutorial</b> button at the top.</p></> },];
const envSig = (D) => JSON.stringify([...D.envelopes].sort((a, b) => a._id.localeCompare(b._id)).map(({ _id, group, icon, name, need, freq, dueDay, dueMonth, saveOver, dues }) => [_id, group, icon, name, need, freq, dueDay, dueMonth, saveOver, dues]));
function Tutorial({ D, p, go, close, hidden }) {
  const [i, setI] = useState(0);
  const s = TUTORIAL[i], last = i === TUTORIAL.length - 1;
  const snap = useRef(null);
  useEffect(() => { go(s.tab); snap.current = { env: envSig(D), budg: L.budgeted(D, p) }; }, [i]);
  const done = !s.task || (snap.current && (s.task === "edit" ? envSig(D) !== snap.current.env : L.budgeted(D, p) > snap.current.budg));
  const card = <div className={"tut" + (s.task ? " task" : "")} role="dialog" aria-modal={!s.task} aria-label="Tutorial">
    <div className="row"><span className="note">Step {i + 1} of {TUTORIAL.length}</span></div>
    <h2>{s.t}</h2><div>{s.b}</div>
    {s.task && <div className={"todo " + (done ? "ok" : "")}>{done ? "✅ Nice! You did it." : "👉 " + s.todo}</div>}
    <div className="row" style={{ marginTop: 12 }}>{i > 0 && <button className="g" onClick={() => setI(i - 1)}>Back</button>}<span className="sp" />
      {last ? <button className="b gold" onClick={close}>Finish</button> : <button className="b gold" disabled={!done} onClick={() => setI(i + 1)}>Next</button>}</div>
  </div>;
  if (hidden) return null;
  return s.task ? card : <div className="tut-bg">{card}</div>;
}

// On phones, tables become stacked boxes; each cell needs its column name as a label.
function useCellLabels() {
  useEffect(() => {
    const label = () => document.querySelectorAll("main table").forEach((t) => {
      const heads = [...t.querySelectorAll("thead th")].map((th) => th.textContent.trim());
      t.querySelectorAll("tbody tr").forEach((tr) => [...tr.children].forEach((td, i) => {
        const l = td.colSpan > 1 ? "" : heads[i] || ""; if (td.getAttribute("data-label") !== l) td.setAttribute("data-label", l); }));
    });
    label(); const mo = new MutationObserver(label);
    mo.observe(document.querySelector("main") || document.body, { childList: true, subtree: true });
    return () => mo.disconnect();
  }, []);
}

function Main({ D }) {
  useCellLabels();
  const [tab, setTab] = useState("dash");
  const [editing, setEditing] = useState(null), [menu, setMenu] = useState(false);
  const seenKey = "tutorialSeen:" + D.profile.userId;
  const [tut, setTut] = useState(() => { try { return !localStorage.getItem(seenKey); } catch { return false; } });
  const closeTut = () => { setTut(false); try { localStorage.setItem(seenKey, "1"); } catch {} };
  const { signOut } = useAuthActions();
  const updateProfile = useMutation(api.budget.updateProfile);
  const p = D.periods.find((x) => x._id === D.profile.cur) || D.periods[D.periods.length - 1];
  const ro = p.closed && ["budget", "tx", "accounts"].includes(tab);
  const props = { D, p, ro, openEnv: setEditing };
  return (
    <>
      <header>
        <h1>Envelopes</h1>
        <nav>{[["dash", "Dashboard", "🏠"], ["budget", "Budget", "💵"], ["tx", "Transactions", "🧾"], ["accounts", "Accounts", "🏦"], ["setup", "Envelopes", "✉️"], ["settings", "Settings", "⚙️"]].map(([k, l, ic]) =>
          <button key={k} className={tab === k ? "on" : ""} onClick={() => { setTab(k); window.scrollTo(0, 0); }}><span className="nav-ic">{ic}</span><span className="nav-l">{l}</span></button>)}</nav>
        <div className="row">
          <select aria-label="Pay period" value={p._id} onChange={(e) => updateProfile({ cur: e.target.value })}>
            {D.periods.map((x) => <option key={x._id} value={x._id}>{L.label(x)}{x.closed ? " (closed)" : ""}</option>)}</select>
          {FEEDBACK_URL && <a className="g" href={FEEDBACK_URL} target="_blank" rel="noopener">Send feedback</a>}
          <span className="menu-wrap"><button className="g menu-btn" aria-label="Menu" aria-expanded={menu} onClick={() => setMenu(!menu)}>☰</button>
            <span className={"menu " + (menu ? "open" : "")} onClick={() => setMenu(false)}>
              <button className="g" onClick={() => setTut(true)}>Tutorial</button>
              <button className="g" onClick={() => signOut()}>Sign out</button></span></span>
        </div>
      </header>
      <main className={ro ? "ro" : ""}>
        {tab === "dash" && <Dashboard D={D} openEnv={setEditing} />}
        {tab === "budget" && <Budget {...props} />}
        {tab === "tx" && <Transactions {...props} />}
        {tab === "accounts" && <Accounts {...props} />}
        {tab === "setup" && <EnvelopeList {...props} />}
        {tab === "settings" && <Settings {...props} />}
      </main>
      <footer>Your budget is saved to your account. Envelopes never connects to your bank.</footer>
      {tut && <Tutorial D={D} p={p} go={setTab} close={closeTut} hidden={!!editing} />}
      {editing && <EnvelopeModal D={D} p={p} env={editing} close={() => setEditing(null)} />}
    </>
  );
}

const acctName = (D, id) => D.accounts.find((a) => a._id === id)?.name || "(removed)";
const AcctSelect = ({ D, value, onChange, id }) => (
  <select id={id} value={value} onChange={(e) => onChange(e.target.value)}>{D.accounts.map((a) => <option key={a._id} value={a._id}>{a.name}</option>)}</select>);
const EnvSelect = ({ D, value, onChange, id, style }) => (
  <select id={id} style={style} value={value} onChange={(e) => onChange(e.target.value)}>
    <option value="">— pick envelope —</option>
    {Object.keys(GROUPS).map((g) => <optgroup key={g} label={GROUPS[g]}>
      {D.envelopes.filter((e) => e.group === g).map((e) => <option key={e._id} value={e._id}>{e.icon} {e.name}</option>)}</optgroup>)}
  </select>);

// ================= Budget =================
// "Save progress": everything already saves as you type; this waits for any in-flight saves and confirms it.
function SaveButton({ small }) {
  const convex = useConvex(); const [st, setSt] = useState("");
  async function go() {
    setSt("saving");
    for (let i = 0; i < 50 && convex.connectionState().hasInflightRequests; i++) await new Promise((r) => setTimeout(r, 100));
    const ok = !convex.connectionState().hasInflightRequests;
    setSt(ok ? "saved" : "wait"); setTimeout(() => setSt(""), 3000);
  }
  return <button className={"b save " + (small ? "small" : "")} onClick={go} disabled={st === "saving"}>
    {st === "saving" ? "Saving…" : st === "saved" ? "✅ Saved" : st === "wait" ? "Still saving, check your internet" : "💾 Save progress"}</button>;
}

// ================= Dashboard: live envelope balances, quick spending =================
function Dashboard({ D }) {
  const p = [...D.periods].reverse().find((x) => !x.closed) || D.periods[D.periods.length - 1];
  const addM = useMutation(api.budget.addTransactions), ruleM = useMutation(api.budget.setRule);
  const [spend, setSpend] = useState(null); // envelope id with the open form
  const [f, setF] = useState({ amt: "", vendor: "", date: "", account: "" });
  const total = D.envelopes.reduce((t, e) => t + (p.open[e._id] || 0) + L.spent(D, p, e._id), 0), rem = L.remain(D, p);
  function open(e) {
    const today = L.iso(new Date());
    setF({ amt: "", vendor: "", date: today < p.start ? p.start : today > p.end ? p.end : today, account: D.accounts[0]?._id || "" }); setSpend(e._id);
  }
  async function save(e) {
    const cents = c(f.amt); if (!cents) return alert("Enter an amount.");
    await addM({ periodId: p._id, items: [{ date: f.date, vendor: f.vendor.trim() || e.name, env: e._id, cents: -cents, account: f.account }] });
    if (f.vendor.trim()) ruleM({ key: L.ruleKey(f.vendor), env: e._id });
    setSpend(null);
  }
  return <>
    <p style={{ marginTop: 0 }}>{D.profile.name ? `Hi ${D.profile.name} 👋 ` : ""}Here's what's in every envelope right now: what carried over when you closed your last period, minus what you've spent since. Money you give out on the Budget page shows up here after you close the period.</p>
    <div className="stats"><Stat l="In all envelopes" v={fmt(total)} /></div>
    {Object.keys(GROUPS).map((g) => { const list = D.envelopes.filter((e) => e.group === g); if (!list.length) return null;
      return <div key={g} className="card grp" style={{ "--c": `var(--${g})` }}><h3 style={{ marginTop: 0 }}>{GROUPS[g]}</h3>
        <div className="env-grid">{list.map((e) => { const start = p.open[e._id] || 0, sp = -L.spent(D, p, e._id), b = start - sp; // closed-period balance minus spending since; this period's budgeting isn't counted
          const pct = start > 0 ? Math.max(0, Math.min(100, (b / start) * 100)) : 0;
          return <div key={e._id} className={"env-card " + (b < 0 ? "neg" : "")}>
            <div className="row"><span className="env-ic">{e.icon}</span><b className="sp">{e.name}</b></div>
            <div className={"env-bal money " + (b < 0 ? "neg" : "")}>{fmt(b)}</div>
            {start > 0 && <div className="bar" title={`${pct.toFixed(0)}% left`}><i style={{ width: pct + "%" }} /></div>}
            <div className="note">{sp ? `${fmt(sp)} spent this period` : "Nothing spent yet"}</div>
            {spend === e._id ? <div className="spend">
              <input className="amt" autoFocus placeholder="Amount" value={f.amt} onChange={(ev) => setF({ ...f, amt: ev.target.value })} onKeyDown={(ev) => ev.key === "Enter" && save(e)} />
              <input placeholder="Vendor (optional)" value={f.vendor} onChange={(ev) => setF({ ...f, vendor: ev.target.value })} />
              <input type="date" aria-label="Date" value={f.date} min={p.start} max={p.end} onChange={(ev) => setF({ ...f, date: ev.target.value })} />
              <AcctSelect D={D} value={f.account} onChange={(v) => setF({ ...f, account: v })} />
              <div className="row"><button className="g" onClick={() => setSpend(null)}>Cancel</button><span className="sp" /><button className="b gold" onClick={() => save(e)}>Add</button></div>
            </div> : <button className="g" onClick={() => open(e)}>– Spend</button>}
          </div>; })}</div></div>; })}
    <p className="note">Spending you add here shows on the Transactions page and lowers the envelope right away. Budget your next paycheck on the Budget page.</p>
  </>;
}

function Budget({ D, p, openEnv }) {
  const setAlloc = useMutation(api.budget.setAlloc), setIncomes = useMutation(api.budget.setIncomes);
  const closeM = useMutation(api.budget.closePeriod), undoM = useMutation(api.budget.undoClose);
  const sched = D.profile.sched, inc = L.income(p), rem = L.remain(D, p);
  const upInc = (id, k, v) => setIncomes({ periodId: p._id, incomes: p.incomes.map((i) => (i.id === id ? { ...i, [k]: v } : i)) });
  const alloc = (id, cents) => setAlloc({ periodId: p._id, env: id, cents: cents || 0 });
  // Never let a button give out more than is left to budget: raising an envelope is capped at its current amount + what's left.
  const capTo = (a, want) => (want <= a ? want : Math.min(want, a + Math.max(0, rem)));
  const give = (id, a, want) => { if (want > a && rem <= 0) return alert("You have nothing left to budget. Add income, or lower another envelope first."); alloc(id, capTo(a, want)); };
  const last = D.periods[D.periods.length - 1], prev = D.periods[D.periods.length - 2];
  const canUndo = p.closed && prev && p._id === prev._id && !L.txOf(D, last).length;

  async function close() {
    const un = L.txOf(D, p).filter((t) => !t.to && !t.env).length;
    if (un && !confirm(`${un} transaction(s) have no envelope yet. Close anyway?`)) return;
    const today = L.iso(new Date());
    if (today < p.end && !confirm(`Wait! This pay period doesn't end until ${L.fmtD(p.end)}.\n\nOnly close it after your last payday in it, once every transaction is in. Closing moves you to the NEXT pay period.\n\nClose it early anyway?`)) return;
    if (!confirm("Close this period and start your next one?")) return;
    const start = L.addDays(p.end, 1), open = {}, al = {}, acctOpen = {};
    D.envelopes.forEach((e) => { open[e._id] = L.bal(D, p, e._id); al[e._id] = 0; });
    D.accounts.forEach((a) => { acctOpen[a._id] = L.acctBal(D, p, a._id); });
    const seen = new Set();
    const incomes = p.incomes.filter((i) => { if (seen.has(i.source) && i.source !== "Paycheck") return false; seen.add(i.source); return true; })
      .map((i) => ({ id: L.uid(), source: i.source, cents: i.cents, received: false, date: "", account: i.account }));
    await closeM({ periodId: p._id, start, end: L.periodEnd(start, sched), open, alloc: al, acctOpen, carry: rem, incomes });
    window.scrollTo(0, 0);
  }
  return (<>
    {!p.closed && <div className={"left-box " + (rem < 0 ? "neg" : rem === 0 ? "pos" : "")} aria-live="polite">
      <span>Left to budget</span><b>{fmt(rem)}</b>{rem < 0 && <small>Too much given out</small>}{rem === 0 && <small>✅ Every dollar has a job</small>}<SaveButton small /></div>}
    {D.profile.name && <p style={{ marginTop: 0 }}>Hi {D.profile.name} 👋</p>}
    <div className="stats">
      <Stat l="Income received" v={fmt(inc)} /><Stat l="Budgeted this period" v={fmt(L.budgeted(D, p))} />
      <Stat l="Not yet budgeted" v={fmt(rem)} cls={rem < 0 ? "neg" : rem === 0 ? "pos" : ""} /><Stat l="In all envelopes" v={fmt(L.envTotal(D, p))} />
    </div>
    {rem < 0 && <div className="card neg">You've budgeted {fmt(-rem)} more than you have. Lower an envelope or add income.</div>}
    <div className="card">
      <div className="row"><h2 style={{ margin: 0 }}>Income</h2><span className="sp" />
        <button className="g" onClick={() => setIncomes({ periodId: p._id, incomes: [...p.incomes, { id: L.uid(), source: "", cents: 0, received: false, date: "", account: D.accounts[0]?._id || "" }] })}>+ Income line</button></div>
      <div className="scroll"><table><thead><tr><th>Source</th><th className="n">Amount</th><th>Received</th><th>Date</th><th>Into</th><th /></tr></thead><tbody>
        {p.incomes.map((i) => <tr key={i.id}>
          <td><Txt value={i.source} placeholder="e.g. Paycheck" onSave={(v) => upInc(i.id, "source", v)} /></td>
          <td className="n"><Amt cents={i.cents} onSave={(v) => upInc(i.id, "cents", v || 0)} /></td>
          <td><label><input type="checkbox" checked={i.received} onChange={(e) => upInc(i.id, "received", e.target.checked)} /> {i.received ? "✅" : "❌"}</label></td>
          <td><input type="date" value={i.date} onChange={(e) => upInc(i.id, "date", e.target.value)} /></td>
          <td><AcctSelect D={D} value={i.account} onChange={(v) => upInc(i.id, "account", v)} /></td>
          <td><button className="x" aria-label="Remove" onClick={() => setIncomes({ periodId: p._id, incomes: p.incomes.filter((x) => x.id !== i.id) })}>×</button></td></tr>)}
      </tbody></table></div>
    </div>
    {!D.envelopes.length && <div className="card">No envelopes yet. <button className="b" onClick={() => openEnv({ group: "VM" })}>Make your first envelope</button></div>}
    {Object.keys(GROUPS).map((g) => {
      const list = D.envelopes.filter((e) => e.group === g); if (!list.length) return null;
      const sumA = list.reduce((s, e) => s + (p.alloc[e._id] || 0), 0);
      return <div key={g} className="card grp" style={{ "--c": `var(--${g})` }}>
        <div className="row"><h3 style={{ margin: 0 }}>{GROUPS[g]}</h3><span className="sp" /><button className="g" onClick={() => openEnv({ group: g })}>+ Envelope</button></div>
        <div className="scroll"><table><thead><tr><th>Envelope</th><th className="n">{g[1] === "S" ? "Goal" : "Needed"}</th><th className="n hide-s">Previous</th>
          <th className="n">This period</th><th className="n hide-s">Spent</th><th className="n">Balance</th><th /></tr></thead><tbody>
          {list.map((e) => {
            const a = p.alloc[e._id] || 0, b = L.bal(D, p, e._id), sp = L.spent(D, p, e._id), o = p.open[e._id] || 0, sg = L.suggest(e, sched);
            let extra = null;
            if (L.sink(e)) {
              const pct = e.need ? Math.min(100, Math.max(0, (b / e.need) * 100)) : 0;
              extra = <>{e.need ? (b >= e.need ? "✅" : <div className="bar" title={`${pct.toFixed(0)}% of goal`}><i style={{ width: pct + "%" }} /></div>) : null}
                {e.need && b < e.need ? <button className="g" title="Put in what reaches the goal (or whatever you have left to budget)" onClick={() => give(e._id, a, a + (e.need - b))}>Top up</button> : null}</>;
            } else if (sg > a) extra = <button className="g" title="Fill this envelope with the suggested amount for one paycheck" onClick={() => give(e._id, a, sg)}>Fill {fmt(sg)}</button>;
            return <tr key={e._id}>
              <td>{e.icon} <button className="name" onClick={() => openEnv(e)}>{e.name}</button> {L.dueText(e) && <span className="tag">{L.dueText(e)}</span>}</td>
              <td className="n">{L.needLabel(e)}</td><td className={"n hide-s " + (o < 0 ? "neg" : "")}>{fmt(o)}</td>
              <td className="n"><Amt cents={a} onSave={(v) => alloc(e._id, v)} /></td>
              <td className="n hide-s mute">{sp ? fmt(sp) : ""}</td><td className={"n money " + (b < 0 ? "neg" : "")}>{fmt(b)}</td>
              <td><div className="row" style={{ gap: 6, flexWrap: "nowrap" }}>{extra}</div></td></tr>;
          })}
          <tr><td><b>Total</b></td><td /><td className="hide-s" /><td className="n"><b>{fmt(sumA)}</b></td><td className="hide-s" /><td /><td /></tr>
        </tbody></table></div></div>;
    })}
    <div className="card row">
      <div className="sp note">{p.closed ? "This period is closed. Its balances carried into the next period." : "When the period is over and every transaction is in, close it. Every envelope and account balance carries into your next pay period."}</div>
      {!p.closed && <><SaveButton /><button className="b" onClick={close}>Close period</button></>}
      {canUndo && <button className="g undo" onClick={() => undoM({ periodId: last._id })}>Undo close</button>}
    </div>
  </>);
}
const Stat = ({ l, v, cls = "" }) => <div className="stat"><div className="l">{l}</div><div className={"v " + cls}>{v}</div></div>;

// ================= Envelope edit window =================
function EnvelopeModal({ D, p, env, close }) {
  const save = useMutation(api.budget.saveEnvelope), del = useMutation(api.budget.deleteEnvelope);
  const [e, setE] = useState({ icon: "💰", name: "", need: 0, freq: "monthly", dueDay: 0, dueMonth: 0, saveOver: 0, group: "VM", ...env });
  const [need, setNeed] = useState(dol(e.need));
  const set = (k, v) => setE({ ...e, [k]: v });
  const fm = e.group === "FM", sk = e.group[1] === "S";
  useEffect(() => { const k = (ev) => ev.key === "Escape" && close(); document.addEventListener("keydown", k); return () => document.removeEventListener("keydown", k); }, [close]);
  async function submit() {
    if (!e.name.trim()) return alert("Give the envelope a name.");
    const dues = fm && e.freq !== "monthly" ? L.duesOf(e) : undefined;
    const fields = { group: e.group, icon: e.icon, name: e.name.trim(), need: c(need), freq: e.freq, dueDay: dues ? dues[0].d : +e.dueDay, dueMonth: dues ? dues[0].m : +e.dueMonth, saveOver: +e.saveOver || 0, ...(dues ? { dues } : {}) };
    await save(e._id ? { id: e._id, ...fields } : { ...fields });
    close();
  }
  async function remove() {
    const has = D.transactions.some((t) => t.env === e._id) || D.periods.some((x) => (x.open[e._id] || 0) || (x.alloc[e._id] || 0));
    if (has) return alert("This envelope still has money or transactions. Set its amount to $0 and move its transactions to another envelope first.");
    if (!confirm("Delete this envelope?")) return;
    await del({ id: e._id }); close();
  }
  return <div className="modal-bg" onClick={(ev) => ev.target === ev.currentTarget && close()}><div className="modal" role="dialog" aria-label="Envelope">
    <h2>{e._id ? "Edit envelope" : "New envelope"}</h2>
    <div className="field"><label>Name</label><input autoFocus={!e._id} value={e.name} onChange={(ev) => set("name", ev.target.value)} placeholder="e.g. Groceries" /></div>
    <div className="field"><label>Icon</label><div className="icons">{ICONS.map((i) => <button key={i} className={i === e.icon ? "on" : ""} onClick={() => set("icon", i)}>{i}</button>)}</div></div>
    <div className="field"><label>Type</label><select value={e.group} onChange={(ev) => set("group", ev.target.value)}>{Object.entries(GROUPS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
      <span className="note">{GROUP_HELP[e.group]}</span></div>
    {fm ? <>
      <div className="two"><div className="field"><label>Bill amount</label><input className="amt" style={{ width: "100%" }} value={need} onChange={(ev) => setNeed(ev.target.value)} /></div>
        <div className="field"><label>How often</label><select value={e.freq} onChange={(ev) => setE({ ...e, freq: ev.target.value, dues: L.duesOf(e, ev.target.value).slice(0, 1) })}>{Object.entries(FREQ).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select></div></div>
      {e.freq === "monthly" ? <div className="field"><label>Due day</label><select value={e.dueDay} onChange={(ev) => set("dueDay", +ev.target.value)}><option value={0}>—</option>
        {Array.from({ length: 31 }, (_, i) => <option key={i} value={i + 1}>{ord(i + 1)}</option>)}</select></div>
      : <div className="field"><label>{L.duesOf(e).length === 1 ? "Due date" : `Due dates (${L.duesOf(e).length} payments a year)`}</label>
        {L.duesOf(e).map((x, k) => { const upd = (f, val) => { const cur = L.duesOf(e), first = { ...cur[0], [f]: +val };
            setE({ ...e, dues: k === 0 ? L.duesOf({ dues: [first] }, e.freq) : cur.map((y, j) => j === k ? { ...y, [f]: +val } : y) }); };
          return <div key={k} className="row" style={{ marginBottom: 6 }}><span className="note" style={{ width: 70 }}>Payment {k + 1}</span>
            <select aria-label={`Payment ${k + 1} month`} value={x.m} onChange={(ev) => upd("m", ev.target.value)}>{MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}</select>
            <select aria-label={`Payment ${k + 1} day`} value={x.d} onChange={(ev) => upd("d", ev.target.value)}>{Array.from({ length: 31 }, (_, i) => <option key={i} value={i + 1}>{ord(i + 1)}</option>)}</select></div>; })}
        <span className="note">Pick the date each payment is due. Change the first one and the rest fill in, then adjust any that differ.</span></div>}
      <div className="field"><label>Save it over how many paychecks? (optional)</label>
        <input className="amt" style={{ width: 100 }} placeholder="auto" value={e.saveOver || ""} onChange={(ev) => set("saveOver", +ev.target.value || 0)} />
        <span className="note">Leave blank to spread it evenly until it's due. Set a smaller number to have it saved early.</span></div>
    </> : <div className="field"><label>{sk ? "Goal" : "Monthly amount"}</label><input className="amt" style={{ width: 140 }} value={need} onChange={(ev) => setNeed(ev.target.value)} /></div>}
    <div className="row" style={{ marginTop: 8 }}>{e._id && <button className="g" style={{ color: "var(--red)" }} onClick={remove}>Delete</button>}<span className="sp" />
      <button className="g" onClick={close}>Cancel</button><button className="b gold" onClick={submit}>{e._id ? "Save" : "Create"}</button></div>
  </div></div>;
}

// ================= Envelopes list =================
function EnvelopeList({ D, openEnv }) {
  const reorder = useMutation(api.budget.reorderEnvelopes).withOptimisticUpdate((store, { ids }) => {
    const cur = store.getQuery(api.budget.load, {}); if (!cur?.envelopes) return;
    const pos = Object.fromEntries(ids.map((id, i) => [id, i]));
    store.setQuery(api.budget.load, {}, { ...cur, envelopes: cur.envelopes.map((e) => ({ ...e, order: pos[e._id] ?? e.order })).sort((a, b) => a.order - b.order) });
  });
  const [drag, setDrag] = useState(null), [over, setOver] = useState(null);
  // move envelope `id` to sit where `target` is (same group), or one step with dir
  function move(id, target) {
    const ids = D.envelopes.map((e) => e._id), from = ids.indexOf(id), to = ids.indexOf(target);
    if (from < 0 || to < 0 || from === to) return;
    ids.splice(from, 1); ids.splice(to, 0, id); reorder({ ids });
  }
  return <>
    <div className="card note">Click any envelope to change its name, icon, type, amount, how often it's due and the due dates. Drag ⠿ to put them in the order you want.</div>
    {Object.keys(GROUPS).map((g) => { const list = D.envelopes.filter((e) => e.group === g), sk = g[1] === "S";
      return <div key={g} className="card grp" style={{ "--c": `var(--${g})` }}>
        <div className="row"><div><h3 style={{ margin: 0 }}>{GROUPS[g]}</h3><span className="note">{GROUP_HELP[g]}</span></div><span className="sp" /><button className="g" onClick={() => openEnv({ group: g })}>+ Envelope</button></div>
        <div className="scroll"><table><thead><tr><th style={{ width: 28 }} /><th>Envelope</th><th className="n">{sk ? "Goal" : "Amount"}</th>{!sk && <th className="n">Per paycheck</th>}<th className="hide-s">Due</th></tr></thead><tbody>
          {list.map((e, i) => <tr key={e._id} draggable onDragStart={(ev) => { setDrag(e._id); ev.dataTransfer.effectAllowed = "move"; }}
            onDragOver={(ev) => { if (drag && D.envelopes.find((x) => x._id === drag)?.group === g) { ev.preventDefault(); setOver(e._id); } }}
            onDragEnd={() => { setDrag(null); setOver(null); }} onDrop={(ev) => { ev.preventDefault(); if (drag) move(drag, e._id); setDrag(null); setOver(null); }}
            className={(drag === e._id ? "dragging " : "") + (over === e._id && drag !== e._id ? "drop" : "")}>
            <td className="nowrap"><span className="grip" title="Drag to move">⠿</span></td>
            <td>{e.icon} <button className="name" onClick={() => openEnv(e)}>{e.name}</button></td><td className="n">{L.needLabel(e)}</td>
            {!sk && <td className="n">{fmt(L.suggest(e, D.profile.sched))}</td>}<td className="hide-s mute">{L.dueText(e)}</td></tr>)}
          {!list.length && <tr><td colSpan={5} className="mute">None yet.</td></tr>}
        </tbody></table></div></div>; })}
  </>;
}

// ================= Transactions =================
// ================= edit one transaction =================
function TxModal({ D, tx, close }) {
  const editM = useMutation(api.budget.editTransaction);
  const tr = !!tx.to;
  const [f, setF] = useState({ date: tx.date, vendor: tx.vendor, env: tx.env, amt: dol(tr ? tx.cents : -tx.cents), account: tx.account, to: tx.to || "" });
  const set = (k, v) => setF({ ...f, [k]: v });
  useEffect(() => { const k = (ev) => ev.key === "Escape" && close(); document.addEventListener("keydown", k); return () => document.removeEventListener("keydown", k); }, [close]);
  async function save() {
    const cents = c(f.amt); if (!cents) return alert("Enter an amount.");
    if (tr && f.account === f.to) return alert("Pick two different accounts.");
    try { await editM({ id: tx._id, date: f.date, vendor: tr ? tx.vendor : f.vendor.trim(), env: tr ? "" : f.env, cents: tr ? cents : -cents, account: f.account, ...(tr ? { to: f.to } : {}) }); close(); }
    catch (e) { alert(e.data || e.message); }
  }
  return <div className="modal-bg" onClick={(ev) => ev.target === ev.currentTarget && close()}><div className="modal" role="dialog" aria-label="Edit transaction">
    <h2>{tr ? "Edit transfer" : "Edit transaction"}</h2>
    <div className="two"><div className="field"><label>Date</label><input type="date" value={f.date} onChange={(e) => set("date", e.target.value)} /></div>
      <div className="field"><label>Amount</label><input className="amt" style={{ width: "100%" }} value={f.amt} onChange={(e) => set("amt", e.target.value)} />
        {!tr && <span className="note">Use a minus sign for a refund (−20.00).</span>}</div></div>
    {tr ? <div className="two"><div className="field"><label>From</label><AcctSelect D={D} value={f.account} onChange={(v) => set("account", v)} /></div>
        <div className="field"><label>To</label><AcctSelect D={D} value={f.to} onChange={(v) => set("to", v)} /></div></div>
      : <><div className="field"><label>Vendor</label><input value={f.vendor} onChange={(e) => set("vendor", e.target.value)} /></div>
        <div className="two"><div className="field"><label>Envelope</label><EnvSelect D={D} value={f.env} onChange={(v) => set("env", v)} /></div>
          <div className="field"><label>Account</label><AcctSelect D={D} value={f.account} onChange={(v) => set("account", v)} /></div></div></>}
    <div className="row" style={{ marginTop: 8 }}><span className="sp" /><button className="g" onClick={close}>Cancel</button><button className="b gold" onClick={save}>Save</button></div>
  </div></div>;
}

// ================= Reconcile one account, QuickBooks-style =================
function Reconcile({ D, p }) {
  const [acct, setAcct] = useState(D.accounts[0]?._id || "");
  const setBank = useMutation(api.budget.setBank), clearM = useMutation(api.budget.setCleared), setIncomes = useMutation(api.budget.setIncomes);
  if (!acct) return null;
  const items = [
    ...p.incomes.filter((i) => i.received && i.account === acct).map((i) => ({ key: "i" + i.id, date: i.date || p.start, what: i.source || "Income", cents: i.cents, on: !!i.cleared,
      toggle: (on) => setIncomes({ periodId: p._id, incomes: p.incomes.map((x) => x.id === i.id ? { ...x, cleared: on } : x) }) })),
    ...L.txOf(D, p).filter((t) => t.account === acct || t.to === acct).map((t) => ({ key: t._id, date: t.date,
      what: t.to ? `Transfer ${t.account === acct ? "to " + acctName(D, t.to) : "from " + acctName(D, t.account)}` : t.vendor,
      cents: t.to ? (t.account === acct ? -t.cents : t.cents) : t.cents, on: (t.cleared || []).includes(acct),
      toggle: (on) => clearM({ id: t._id, account: acct, on }) })),
  ].sort((a, b) => a.date.localeCompare(b.date));
  const begin = p.acctOpen[acct] || 0, stmt = p.bank[acct];
  const cleared = begin + items.filter((x) => x.on).reduce((s, x) => s + x.cents, 0);
  const diff = stmt == null ? null : stmt - cleared;
  const done = items.filter((x) => x.on).length;
  return <div className="card"><div className="row"><h2 style={{ margin: 0 }}>Reconcile</h2><span className="sp" />
      <AcctSelect D={D} value={acct} onChange={setAcct} /></div>
    <p className="note">Open your bank or card statement. Type its ending balance, then check off each line that matches. When the difference is $0.00, you're reconciled. Anything left unchecked is missing from your statement, or entered twice here.</p>
    <div className="stats">
      <Stat l="Beginning balance" v={fmt(begin)} />
      <div className="stat"><div className="l">Statement ending balance</div><div className="v"><Amt cents={stmt ?? null} placeholder="Type it" onSave={(v) => setBank({ periodId: p._id, account: acct, cents: v ?? undefined })} /></div></div>
      <Stat l={`Cleared (${done} of ${items.length})`} v={fmt(cleared)} />
      <Stat l="Difference" v={diff == null ? "—" : fmt(diff)} cls={diff == null ? "" : diff === 0 ? "pos" : "neg"} />
    </div>
    {diff === 0 && <div className="todo ok">✅ Reconciled! Your checked lines match the statement.</div>}
    <div className="scroll"><table><thead><tr><th>✓</th><th>Date</th><th>Description</th><th className="n">Amount</th></tr></thead><tbody>
      {items.map((x) => <tr key={x.key} className={x.on ? "cleared" : ""}>
        <td><input type="checkbox" aria-label={"Check off " + x.what} checked={x.on} onChange={(e) => x.toggle(e.target.checked)} /></td>
        <td>{L.fmtD(x.date)}</td><td>{x.what}</td><td className={"n money " + (x.cents < 0 ? "" : "pos")}>{fmt(x.cents)}</td></tr>)}
      {!items.length && <tr><td colSpan={4} className="mute">Nothing in this account this period.</td></tr>}
    </tbody></table></div>
    <div className="row" style={{ marginTop: 8 }}><span className="note sp">Ending balance in the app: <b>{fmt(L.acctBal(D, p, acct))}</b></span>
      {done > 0 && <button className="g" onClick={() => items.filter((x) => x.on).forEach((x) => x.toggle(false))}>Uncheck all</button>}</div>
  </div>;
}

function Transactions({ D, p }) {
  const addM = useMutation(api.budget.addTransactions), assignM = useMutation(api.budget.assign), delM = useMutation(api.budget.deleteTransaction), ruleM = useMutation(api.budget.setRule);
  const card = D.accounts.find((a) => /credit/i.test(a.name)) || D.accounts[0];
  const today = L.iso(new Date());
  const [n, setN] = useState({ date: today >= p.start && today <= p.end ? today : p.start, vendor: "", amt: "", env: "", account: card?._id || "" });
  const [t, setT] = useState({ date: L.iso(new Date()) > p.end ? p.end : L.iso(new Date()), amt: "", from: D.accounts[0]?._id || "", to: card?._id || "" });
  const [imp, setImp] = useState(card?._id || ""), [msg, setMsg] = useState(""), [ed, setEd] = useState(null);
  const list = L.txOf(D, p).slice().sort((a, b) => b.date.localeCompare(a.date));
  const un = list.filter((x) => !x.to && !x.env).length;

  async function add() {
    const cents = c(n.amt); if (!cents) return alert("Enter an amount.");
    await addM({ periodId: p._id, items: [{ date: n.date, vendor: n.vendor.trim(), env: n.env, cents: -cents, account: n.account }] });
    if (n.env && n.vendor.trim()) ruleM({ key: L.ruleKey(n.vendor), env: n.env });
    setN({ ...n, vendor: "", amt: "", env: "" });
  }
  async function transfer() {
    const cents = c(t.amt); if (!cents || t.from === t.to) return alert("Enter an amount and two different accounts.");
    await addM({ periodId: p._id, items: [{ date: t.date || p.end, vendor: "Transfer", env: "", cents, account: t.from, to: t.to }] });
    setT({ ...t, amt: "" });
  }
  async function importCSV(ev) {
    const file = ev.target.files[0]; ev.target.value = ""; if (!file) return;
    const rows = L.parseCSV(await file.text()), hd = (rows[0] || []).map((h) => h.toLowerCase());
    const di = hd.findIndex((h) => h.includes("date")), vi = hd.findIndex((h) => /desc|payee|name|merchant/.test(h));
    const ai = hd.findIndex((h) => h.includes("amount")), dbi = hd.findIndex((h) => h.includes("debit")), cri = hd.findIndex((h) => h.includes("credit"));
    if (di < 0 || vi < 0 || (ai < 0 && dbi < 0)) return setMsg("Could not find date, description and amount columns in that file.");
    const isCard = /credit/i.test(acctName(D, imp)); let dup = 0, skipped = 0; const items = [];
    for (const r of rows.slice(1)) {
      const date = L.toISO(r[di] || ""), vendor = (r[vi] || "").trim();
      const cents = ai >= 0 ? c(r[ai]) : c(r[cri] || 0) - Math.abs(c(r[dbi] || 0));
      if (!cents || !date) continue;
      if (/payment|autopay/i.test(vendor) && cents > 0 && isCard) { skipped++; continue; }
      const same = (x) => x.date === date && x.vendor === vendor && x.cents === cents && x.account === imp;
      if (D.transactions.some(same) || items.some(same)) { dup++; continue; }
      items.push({ date, vendor, env: L.guess(D, vendor), cents, account: imp });
    }
    for (let i = 0; i < items.length; i += 100) await addM({ periodId: p._id, items: items.slice(i, i + 100) });
    setMsg(`Done! Added ${items.length}. Skipped ${dup} duplicate${dup === 1 ? "" : "s"}${skipped ? ` and ${skipped} card payment${skipped === 1 ? "" : "s"} (add those as a transfer)` : ""}.`);
  }
  return <>
    <div className="card"><h2 style={{ marginTop: 0 }}>Add spending</h2>
      <div className="row">
        <input type="date" value={n.date} onChange={(e) => setN({ ...n, date: e.target.value })} />
        <input placeholder="Vendor" value={n.vendor} onChange={(e) => { const v = e.target.value, g = L.guess(D, v); setN({ ...n, vendor: v, env: g || n.env }); }} />
        <input className="amt" placeholder="Amount" value={n.amt} onChange={(e) => setN({ ...n, amt: e.target.value })} onKeyDown={(e) => e.key === "Enter" && add()} />
        <EnvSelect D={D} value={n.env} onChange={(v) => setN({ ...n, env: v })} />
        <AcctSelect D={D} value={n.account} onChange={(v) => setN({ ...n, account: v })} />
        <button className="b" onClick={add}>Add</button></div>
      <p className="note">Type spending as a positive number. Use a minus (−20) for a refund.</p>
      {D.accounts.length > 1 && <><div className="row"><b>Transfer</b>
        <input type="date" aria-label="Transfer date" value={t.date} onChange={(e) => setT({ ...t, date: e.target.value })} />
        <input className="amt" placeholder="Amount" value={t.amt} onChange={(e) => setT({ ...t, amt: e.target.value })} />
        from <AcctSelect D={D} value={t.from} onChange={(v) => setT({ ...t, from: v })} /> to <AcctSelect D={D} value={t.to} onChange={(v) => setT({ ...t, to: v })} />
        <button className="g" onClick={transfer}>Add transfer</button></div>
        <p className="note">Transfers move money between your accounts, for example paying a credit card. They don't touch any envelope.</p></>}
    </div>
    <div className="card"><div className="row"><h2 style={{ margin: 0 }}>Import a statement</h2><span className="sp" />into <AcctSelect D={D} value={imp} onChange={setImp} />
      <label className="b">Choose CSV file<input type="file" accept=".csv" hidden onChange={importCSV} /></label></div>
      <p className="note">{msg || "Download a CSV from your bank's website and choose it here. Duplicates are skipped, and the envelope is guessed from the store name. It learns from what you pick."}</p></div>
    <div className="card"><div className="row"><h2 style={{ margin: 0 }}>This period</h2><span className="sp" />{un > 0 && <span className="neg">{un} need an envelope</span>}</div>
      <div className="scroll"><table><thead><tr><th>Date</th><th>Vendor</th><th>Envelope</th><th className="n">Amount</th><th>Account</th><th /></tr></thead><tbody>
        {list.map((x) => x.to ?
          <tr key={x._id}><td>{L.fmtD(x.date)}</td><td colSpan={2} className="mute">Transfer {acctName(D, x.account)} → {acctName(D, x.to)}</td><td className="n">{fmt(x.cents)}</td><td className="hide-s" />
            <td className="nowrap">{!p.closed && <button className="g edit" onClick={() => setEd(x)}>Edit</button>}<button className="x" onClick={() => delM({ id: x._id })}>×</button></td></tr> :
          <tr key={x._id}><td>{L.fmtD(x.date)}</td><td>{x.vendor}</td>
            <td><EnvSelect D={D} value={x.env} style={x.env ? undefined : { borderColor: "var(--red)" }} onChange={(v) => assignM({ id: x._id, env: v, ruleKey: L.ruleKey(x.vendor) })} /></td>
            <td className={"n " + (x.cents > 0 ? "pos" : "")}>{fmt(-x.cents)}</td><td>{acctName(D, x.account)}</td>
            <td className="nowrap">{!p.closed && <button className="g edit" onClick={() => setEd(x)}>Edit</button>}<button className="x" onClick={() => delM({ id: x._id })}>×</button></td></tr>)}
        {!list.length && <tr><td colSpan={6} className="mute">Nothing yet this period.</td></tr>}
      </tbody></table></div></div>
    {ed && <TxModal D={D} tx={ed} close={() => setEd(null)} />}
    <Reconcile D={D} p={p} />
  </>;
}

// ================= Accounts =================
function Accounts({ D, p }) {
  const setBank = useMutation(api.budget.setBank);
  const et = L.envTotal(D, p), at = L.acctTotal(D, p), rem = L.remain(D, p), diff = at - et - rem;
  return <>
    <div className="card"><h2 style={{ marginTop: 0 }}>Accounts</h2><div className="scroll"><table>
      <thead><tr><th>Account</th><th className="n">Beginning</th><th className="n">Change</th><th className="n">Ending</th><th className="n">Bank says</th><th className="n">Difference</th></tr></thead><tbody>
        {D.accounts.map((a) => { const e = L.acctBal(D, p, a._id), o = p.acctOpen[a._id] || 0, bk = p.bank[a._id];
          return <tr key={a._id}><td>{a.name}</td><td className="n">{fmt(o)}</td><td className="n">{fmt(e - o)}</td><td className="n money">{fmt(e)}</td>
            <td className="n"><Amt cents={bk ?? null} placeholder="—" onSave={(v) => setBank({ periodId: p._id, account: a._id, cents: v ?? undefined })} /></td>
            <td className="n">{bk == null ? "" : bk === e ? <span className="pos">✓</span> : <span className="neg">{fmt(bk - e)}</span>}</td></tr>; })}
        <tr><td><b>Total</b></td><td /><td /><td className="n money"><b>{fmt(at)}</b></td><td /><td /></tr></tbody></table></div>
      <p className="note">Credit cards show as negative while you owe on them. Type what your bank shows in "Bank says" to check each account.</p></div>
    <div className="card"><h2 style={{ marginTop: 0 }}>Does it balance?</h2><table><tbody>
      <tr><td>Money in all envelopes</td><td className="n money">{fmt(et)}</td></tr>
      <tr><td>Not yet budgeted</td><td className="n money">{fmt(rem)}</td></tr>
      <tr><td>Money in all accounts</td><td className="n money">{fmt(at)}</td></tr>
      <tr><td><b>{diff === 0 ? "Balanced" : "Off by"}</b></td><td className="n money"><b className={diff === 0 ? "pos" : "neg"}>{diff === 0 ? "✓" : fmt(diff)}</b></td></tr></tbody></table>
      <p className="note">Every dollar in your accounts should sit in an envelope or in "not yet budgeted". If it's off, look for a transaction with no envelope.</p></div>
  </>;
}

// ================= Settings =================
function Settings({ D, p }) {
  const updateProfile = useMutation(api.budget.updateProfile), addA = useMutation(api.budget.addAccount), renA = useMutation(api.budget.renameAccount),
    delA = useMutation(api.budget.deleteAccount), erase = useMutation(api.budget.eraseAll);
  const [na, setNa] = useState({ name: "", bal: "" });
  return <>
    <div className="card"><h2 style={{ marginTop: 0 }}>You</h2><div className="two">
      <div className="field"><label>Name</label><Txt value={D.profile.name} onSave={(v) => updateProfile({ name: v })} /></div>
      <div className="field"><label>Pay schedule</label><select value={D.profile.sched} onChange={(e) => updateProfile({ sched: e.target.value })}>
        {Object.entries(SCHED).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select>
        <span className="note">Changes suggestions and the length of your next period.</span></div></div></div>
    <div className="card"><h2 style={{ marginTop: 0 }}>Accounts</h2>
      {D.accounts.map((a) => <div key={a._id} className="row" style={{ marginBottom: 6 }}>
        <Txt value={a.name} onSave={(v) => v.trim() && renA({ id: a._id, name: v.trim() })} />
        <button className="x" onClick={() => {
          if (D.periods.some((x) => L.acctBal(D, x, a._id)) || D.transactions.some((t) => t.account === a._id || t.to === a._id) || D.periods.some((x) => x.incomes.some((i) => i.account === a._id)))
            return alert("This account has money or transactions, so it can't be removed.");
          delA({ id: a._id });
        }}>×</button></div>)}
      <div className="row"><input placeholder="New account name" value={na.name} onChange={(e) => setNa({ ...na, name: e.target.value })} />
        <input className="amt" placeholder="Balance" value={na.bal} onChange={(e) => setNa({ ...na, bal: e.target.value })} />
        <button className="g" onClick={() => { if (!na.name.trim()) return; addA({ name: na.name.trim(), cents: c(na.bal), periodId: p._id }); setNa({ name: "", bal: "" }); }}>+ Add account</button></div></div>
    <div className="card"><h2 style={{ marginTop: 0 }}>Start over</h2><p className="note">Erases your whole budget from your account and runs setup again. Your login stays.</p>
      <button className="g" style={{ color: "var(--red)" }} onClick={() => confirm("Erase your whole budget? This can't be undone.") && erase()}>Erase and start over</button></div>
  </>;
}
