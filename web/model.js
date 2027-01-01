// The rules of a savings group. Money is a whole number of ngwee, and a day is text like "2027-01-31".
// Every change plays the whole year again from the start, so an entry for an earlier day can never break a later one.
export class Problem extends Error {}
const stop = (text) => { throw new Problem(text); };

export const KINDS = { save: "Savings", repay: "Loan payment", fine: "Fine", loan: "Loan", spend: "Group expense" };
export const MOST = 1_000_000_000; // K10 million in one entry

export const money = (ngwee) => `${ngwee < 0 ? "−" : ""}K${(Math.abs(ngwee) / 100).toLocaleString("en-GB", { minimumFractionDigits: 2 })}`;

export function toNgwee(text) {
  const clean = String(text).replace(/[,\s]/g, "").replace(/^K/i, "");
  if (!/^\d{1,8}(\.\d{1,2})?$/.test(clean)) stop("Write the amount like 150 or 150.50");
  const [whole, part = ""] = clean.split(".");
  const ngwee = Number(whole) * 100 + Number(part.padEnd(2, "0"));
  if (ngwee < 1 || ngwee > MOST) stop("The amount must be more than zero and at most K10 million");
  return ngwee;
}

// ---- days ---------------------------------------------------------------------------------

export function isDay(v) {
  const at = typeof v === "string" && /^20\d\d-\d\d-\d\d$/.test(v) ? new Date(`${v}T00:00:00Z`) : null;
  return at !== null && !Number.isNaN(at.getTime()) && at.toISOString().slice(0, 10) === v; // refuses 30 February
}
const number = (day) => Date.parse(`${day}T00:00:00Z`) / 86_400_000;
/** The same day some months later. 31 January and one month is the last day of February. */
export function addMonths(day, months) {
  const [y, m, d] = day.split("-").map(Number), last = new Date(Date.UTC(y, m + months, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + months, Math.min(d, last))).toISOString().slice(0, 10);
}

// ---- starting -----------------------------------------------------------------------------

export const RULES = { rate: 1000, times: 3, months: 3, share: "savings" }; // rate in hundredths of a percent

export function newGroup({ name, start, rules = RULES }) {
  return check({ version: 1, name: text(name, 2, 60, "the name of the group"), start, rules: { ...rules }, members: [], entries: [], closed: null, years: [] });
}

function text(v, least, most, what) {
  const clean = String(v ?? "").replace(/\s+/g, " ").trim();
  if (clean.length < least) stop(`Write ${what}`);
  if (clean.length > most) stop(`Make it shorter: ${what}`);
  return clean;
}

export function addMember(group, { name, phone = "" }) {
  open(group);
  const clean = text(name, 2, 60, "the name");
  if (group.members.some((m) => m.name.toLowerCase() === clean.toLowerCase())) stop("This name is already in the group. Add a second name");
  const id = Math.max(0, ...group.members.map((m) => m.id)) + 1;
  return check({ ...group, members: [...group.members, { id, name: clean, phone: text(phone, 0, 20, "the phone number") }] });
}

export function setRules(group, rules) {
  open(group);
  if (rules.rate !== group.rules.rate && group.entries.some((e) => e.kind === "loan" && !e.cancelled)) stop("The interest can't change in a year that already has loans. Everyone agreed to it");
  return check({ ...group, rules: { ...group.rules, ...rules } });
}

const open = (group) => { if (group.closed) stop("This year is closed. Start the next one"); };

// ---- entries ------------------------------------------------------------------------------

/** Adds several entries together, for example a whole meeting. All are saved, or none. */
export function record(group, list) {
  open(group);
  let id = Math.max(0, ...group.entries.map((e) => e.id));
  return check({ ...group, entries: [...group.entries, ...list.map((e) => ({ id: ++id, day: e.day, kind: e.kind, member: e.kind === "spend" ? null : e.member, amount: e.amount, note: text(e.note, 0, 100, "the note"), cancelled: null }))] });
}

export function cancel(group, id, why) {
  open(group);
  const entry = group.entries.find((e) => e.id === id);
  if (!entry) stop("This entry is not there");
  if (entry.cancelled) stop("This entry is already cancelled");
  const reason = text(why, 3, 100, "the reason");
  try {
    return check({ ...group, entries: group.entries.map((e) => (e === entry ? { ...e, cancelled: reason } : e)) });
  } catch (x) {
    throw x instanceof Problem ? new Problem(`Other entries need this one. Without it: ${x.message}`) : x;
  }
}

// ---- playing the year ---------------------------------------------------------------------

const percent = (amount, rate) => Math.round((amount * rate) / 10_000);

/** Adds the interest of every month that has begun by this day. Paying on the last day of a month is in time. */
function charge(loan, day, rate) {
  while (loan.left > 0 && addMonths(loan.day, loan.charged) < day) addInterest(loan, rate);
}
function addInterest(loan, rate) {
  const more = percent(loan.left, rate);
  loan.charged += 1; loan.interest += more; loan.owed += more;
}

/** Works out the whole group at the end of a day. Stops at the first thing that can't be true. */
export function play(group, until) {
  const names = new Map(group.members.map((m) => [m.id, m.name]));
  const people = new Map(group.members.map((m) => [m.id, { ...m, saved: 0, fines: 0, loan: null, loans: [] }]));
  const sum = { box: 0, saved: 0, interest: 0, fines: 0, spent: 0, lent: 0, owed: 0 };
  const list = group.entries.filter((e) => !e.cancelled && e.day <= until).sort((a, b) => a.day.localeCompare(b.day) || (b.kind === "save") - (a.kind === "save") || a.id - b.id);
  list.forEach((e, n) => {
    const p = people.get(e.member), who = names.get(e.member);
    if (e.kind === "save") { p.saved += e.amount; sum.box += e.amount; }
    if (e.kind === "fine") { p.fines += e.amount; sum.fines += e.amount; sum.box += e.amount; }
    if (e.kind === "spend") { sum.spent += e.amount; sum.box -= e.amount; }
    if (e.kind === "loan") {
      if (p.loan) { charge(p.loan, e.day, group.rules.rate); stop(`${who} still has a loan on ${nice(e.day)}. It must be paid back first`); }
      if (e.amount > p.saved * group.rules.times) stop(`${who} can borrow up to ${money(p.saved * group.rules.times)} on ${nice(e.day)}: ${group.rules.times} times the savings`);
      p.loan = { id: e.id, day: e.day, amount: e.amount, left: e.amount, owed: e.amount, interest: 0, charged: 0, due: addMonths(e.day, group.rules.months) };
      p.loans.push(p.loan);
      addInterest(p.loan, group.rules.rate);
      sum.lent += e.amount; sum.box -= e.amount;
    }
    if (e.kind === "repay") {
      if (!p.loan) stop(`${who} has no loan on ${nice(e.day)}`);
      charge(p.loan, e.day, group.rules.rate);
      if (e.amount > p.loan.owed) stop(`${who} owes only ${money(p.loan.owed)} on ${nice(e.day)}`);
      const unpaid = p.loan.owed - p.loan.left, rest = Math.max(0, e.amount - unpaid); // interest is paid first
      p.loan.left -= rest; p.loan.owed -= e.amount; sum.box += e.amount;
      if (!p.loan.owed) { p.loan.paid = e.day; p.loan = null; }
    }
    if (sum.box < 0 && list[n + 1]?.day !== e.day) stop(`There is not enough money in the box on ${nice(e.day)}. ${money(-sum.box)} is missing`);
  });
  for (const p of people.values()) {
    if (p.loan) { charge(p.loan, until, group.rules.rate); p.loan.late = p.loan.due < until; sum.owed += p.loan.owed; }
    sum.saved += p.saved;
    sum.interest += p.loans.reduce((t, l) => t + l.interest, 0);
  }
  return { ...sum, profit: sum.interest + sum.fines - sum.spent, people: [...people.values()] };
}
export const nice = (day) => new Date(`${day}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" });

// ---- sharing out --------------------------------------------------------------------------

/** Divides an amount by weight, exact to the last ngwee. What is left over goes to the largest remainders. */
export function divide(amount, weights) {
  const all = weights.reduce((t, w) => t + w, 0n);
  if (!all) return weights.map(() => 0);
  const sign = amount < 0 ? -1 : 1, whole = BigInt(Math.abs(amount));
  const parts = weights.map((w, i) => ({ i, part: (whole * w) / all, rest: (whole * w) % all }));
  let over = whole - parts.reduce((t, p) => t + p.part, 0n);
  for (const p of [...parts].sort((a, b) => (a.rest === b.rest ? a.i - b.i : a.rest > b.rest ? -1 : 1))) { if (!over) break; p.part += 1n; over -= 1n; }
  return parts.map((p) => sign * Number(p.part) || 0);
}

/** What everyone gets: own savings, a part of the profit, less what is still owed. */
export function shareOut(group, day) {
  const last = group.entries.filter((e) => !e.cancelled).reduce((t, e) => (e.day > t ? e.day : t), group.start);
  if (day < last) stop(`There are entries up to ${nice(last)}. Choose that day or a later one`);
  const now = play(group, day);
  const weight = (p) => group.rules.share === "savings" ? BigInt(p.saved)
    : group.entries.filter((e) => e.kind === "save" && !e.cancelled && e.member === p.id).reduce((t, e) => t + BigInt(e.amount) * BigInt(number(day) - number(e.day) + 1), 0n);
  const parts = divide(now.profit, now.people.map(weight));
  const lines = now.people.map((p, i) => ({ member: p.id, name: p.name, saved: p.saved, profit: parts[i], owed: p.loan?.owed ?? 0, pay: p.saved + parts[i] - (p.loan?.owed ?? 0) }));
  return { day, profit: now.profit, box: now.box, lines, short: lines.filter((l) => l.pay < 0) };
}

export function close(group, day) {
  open(group);
  const s = shareOut(group, day);
  if (!s.lines.some((l) => l.saved)) stop("There are no savings to share yet");
  if (s.short.length) stop(`${s.short[0].name} owes ${money(-s.short[0].pay)} more than their share. This must be paid first`);
  return { ...group, closed: { day, profit: s.profit, box: s.box, lines: s.lines } };
}
export const reopen = (group) => ({ ...group, closed: null });

export function nextYear(group, start) {
  if (!group.closed) stop("Share out this year first");
  if (!isDay(start) || start < group.closed.day) stop("The next year starts after this one");
  const { years, ...old } = group;
  return check({ ...group, start, entries: [], closed: null, years: [...years, old] });
}

// ---- checking everything, also a file that was opened ---------------------------------------

const whole = (v, low, high) => Number.isSafeInteger(v) && v >= low && v <= high;

export function check(group) {
  const bad = () => stop("This file is not a saved group, or it is damaged");
  if (!group || group.version !== 1 || typeof group.name !== "string" || !Array.isArray(group.members) || !Array.isArray(group.entries) || !Array.isArray(group.years)) bad();
  if (!isDay(group.start)) stop("Choose the day the year starts");
  const r = group.rules;
  if (!r || !whole(r.rate, 0, 5000)) stop("The interest must be between 0 and 50 percent a month");
  if (!whole(r.times, 1, 20)) stop("A loan can be 1 to 20 times the savings");
  if (!whole(r.months, 1, 24)) stop("A loan can run for 1 to 24 months");
  if (!["savings", "time"].includes(r.share)) bad();
  const ids = new Set(group.members.map((m) => m.id));
  if (ids.size !== group.members.length || group.members.some((m) => !whole(m.id, 1, 1e6) || typeof m.name !== "string" || typeof m.phone !== "string")) bad();
  if (new Set(group.entries.map((e) => e.id)).size !== group.entries.length) bad();
  for (const e of group.entries) {
    if (!whole(e.id, 1, 1e9) || !Object.hasOwn(KINDS, e.kind) || !whole(e.amount, 1, MOST) || typeof e.note !== "string" || !(e.cancelled === null || typeof e.cancelled === "string")) bad();
    if (!isDay(e.day)) stop("Choose the day");
    if (e.day < group.start) stop(`The year starts on ${nice(group.start)}. Choose that day or a later one`);
    if (e.kind !== "spend" && !ids.has(e.member)) stop("Choose the member");
  }
  play(group, group.entries.reduce((t, e) => (e.day > t ? e.day : t), group.start));
  if (group.closed) {
    const s = shareOut({ ...group, closed: null }, isDay(group.closed.day) ? group.closed.day : bad());
    if (JSON.stringify({ day: s.day, profit: s.profit, box: s.box, lines: s.lines }) !== JSON.stringify(group.closed) || s.short.length) bad();
  }
  for (const y of group.years) { if (!y?.closed) bad(); check({ ...y, years: [] }); }
  return group;
}
