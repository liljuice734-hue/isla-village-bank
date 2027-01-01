import * as m from "./model.js";
import { amount, dialog, el, form, input, select } from "./dom.js";
import { example } from "./example.js";

const KEEP = "isla-village-bank-1", main = document.querySelector("#main"), message = document.querySelector("#message"), nav = document.querySelector("nav");
const today = () => new Date().toLocaleDateString("sv-SE");
let group = null, sample = false, meeting = today();

// ---- keeping -----------------------------------------------------------------------------

function load() {
  const text = localStorage.getItem(KEEP);
  if (!text) return null;
  try { return m.check(JSON.parse(text)); } catch {
    localStorage.setItem(`${KEEP}-damaged-${Date.now()}`, text); // never thrown away
    say("The saved group could not be read. It is kept aside in this browser. Open your last copy.");
    return null;
  }
}
function keep(next, text) {
  if (!sample) {
    try { localStorage.setItem(KEEP, JSON.stringify(next)); } catch { throw new m.Problem("This browser could not save. Nothing was changed"); }
  }
  group = next;
  show();
  say(text);
}
const goTo = (page) => history.pushState(null, "", `#${page}`); // without clearing the message
const say = (text) => (message.textContent = text);

// ---- small parts --------------------------------------------------------------------------

const names = () => group.members.map((p) => [String(p.id), p.name]);
const nameOf = (id) => group.members.find((p) => p.id === id)?.name ?? group.name;
const until = (day) => m.play(group, day);
const lastDay = () => group.entries.reduce((t, e) => (!e.cancelled && e.day > t ? e.day : t), today());
const figures = (...list) => el("div", { class: "box" }, list.map(([value, label]) => el("div", {}, el("b", {}, value), el("span", {}, label))));

function entryRow(e, withName = true) {
  const line = [withName ? nameOf(e.member) : null, m.KINDS[e.kind]].filter(Boolean).join(": ");
  return el("li", { class: e.cancelled ? "off" : null }, el("div", {}, line, el("small", {}, [withName ? null : m.nice(e.day), e.note, e.cancelled && `Cancelled: ${e.cancelled}`].filter(Boolean).join(" · "))), el("b", {}, (["loan", "spend"].includes(e.kind) ? "−" : "+") + m.money(e.amount)),
    e.cancelled || group.closed ? null : el("button", { class: "plain", "aria-label": `Cancel ${line}`, onclick: () => dialog("Cancel this entry?", [el("p", {}, `${line}, ${m.money(e.amount)}. It stays in the list, but no longer counts.`), input("Why?", { name: "why", required: true, maxlength: 100 })], "Cancel the entry", (d) => keep(m.cancel(group, e.id, d.why), "The entry is cancelled.")) }, "Cancel"));
}

// ---- pages --------------------------------------------------------------------------------

function meetingPage() {
  const now = until(meeting), day = el("input", { type: "date", value: meeting, min: group.start, required: true, onchange: (e) => { if (m.isDay(e.target.value)) { meeting = e.target.value; show(); } } });
  const head = [el("h1", {}, "Meeting"), el("label", { class: "day" }, "Day", day),
    figures([m.money(now.box), `Should be in the box on ${m.nice(meeting)}`], [m.money(now.saved), "Saved so far"], [m.money(now.owed), "Owed by members"])];
  const done = group.entries.filter((e) => e.day === meeting).reverse();
  const list = done.length ? [el("h2", {}, `Written down on ${m.nice(meeting)}`), el("ul", {}, done.map((e) => entryRow(e)))] : [];
  if (group.closed) return [head, el("p", {}, "This year is closed. Nothing can be added."), list];
  if (!group.members.length) return [head, el("p", {}, "Add the members first."), addMember()];

  const sum = el("output", {});
  const count = (f) => {
    const all = [...f.querySelectorAll("input[data-kind]")].map((i) => { try { return i.value.trim() ? m.toNgwee(i.value) : 0; } catch { return 0; } }).reduce((a, b) => a + b, 0);
    sum.textContent = all ? `Coming in: ${m.money(all)}` : "";
  };
  const sheet = form({ oninput: () => count(sheet) }, [now.people.map((p) => el("div", { class: "person", role: "group", "aria-label": p.name },
    el("div", {}, p.name, p.loan ? el("small", { class: p.loan.late ? "bad" : null }, `Owes ${m.money(p.loan.owed)}${p.loan.late ? ", late" : ""}`) : null),
    amount("Savings", `save-${p.id}`, { "data-kind": "save" }), p.loan ? amount("Loan payment", `repay-${p.id}`, { "data-kind": "repay" }) : el("span", {}), amount("Fine", `fine-${p.id}`, { "data-kind": "fine" })))], "Save the meeting", (d) => {
    const entries = Object.entries(d).filter(([, v]) => v.trim()).map(([k, v]) => {
      const [kind, id] = k.split("-");
      try { return { day: meeting, kind, member: Number(id), amount: m.toNgwee(v) }; } catch (x) { throw new m.Problem(`${nameOf(Number(id))}: ${x.message}`); }
    });
    if (!entries.length) throw new m.Problem("Write at least one amount");
    keep(m.record(group, entries), `Saved: ${entries.length} ${entries.length === 1 ? "entry" : "entries"}, ${m.money(entries.reduce((t, e) => t + e.amount, 0))}.`);
  });
  const foot = el("div", { class: "foot" }, sum, sheet.lastChild);
  sheet.append(foot);

  const limit = el("p", {}), r = group.rules;
  const loan = form({ oninput: () => hint() }, [el("h2", {}, "Give a loan"), select("To", "member", [["", "Choose"], ...names()]), limit, amount("Amount in kwacha", "amount", { required: true }), input("What for? (optional)", { name: "note", maxlength: 100 })], "Give the loan", (d) => {
    const e = { day: meeting, kind: "loan", member: Number(d.member), amount: m.toNgwee(d.amount), note: d.note };
    keep(m.record(group, [e]), `Loan given to ${nameOf(e.member)}. To pay back by ${m.nice(m.addMonths(meeting, r.months))}.`);
  });
  const hint = () => {
    const p = now.people.find((x) => x.id === Number(loan.elements.member.value));
    limit.textContent = !p ? "" : p.loan ? `Still owes ${m.money(p.loan.owed)}.` : `Can borrow up to ${m.money(Math.min(now.box, p.saved * r.times))} today.`;
  };
  const spend = form({}, [el("h2", {}, "Group expense"), amount("Amount in kwacha", "amount", { required: true }), input("What for?", { name: "note", required: true, maxlength: 100 })], "Write it down", (d) => keep(m.record(group, [{ day: meeting, kind: "spend", amount: m.toNgwee(d.amount), note: d.note }]), "The expense is written down."));
  const result = el("p", { role: "status" });
  const counted = form({}, [el("h2", {}, "Count the box"), amount("Money in the box", "amount", { required: true }), result], "Compare", (d) => {
    const gap = m.toNgwee(d.amount) - now.box;
    result.className = gap ? "bad" : "";
    result.textContent = gap ? `${m.money(Math.abs(gap))} ${gap > 0 ? "too much. Is an entry missing?" : "missing. Count again, then look at today's entries."}` : "Correct. The box and the book agree.";
  });
  return [head, el("div", { class: "columns" }, el("div", {}, sheet, el("br"), list), el("div", { class: "side" }, loan, spend, counted))];
}

const addMember = () => form({ class: "begin" }, [el("h2", {}, "New member"), input("Name", { name: "name", required: true, maxlength: 60 }), input("Phone (optional)", { name: "phone", inputmode: "tel", maxlength: 20 })], "Add", (d) => keep(m.addMember(group, d), `${d.name.trim()} is in the group.`));

function membersPage() {
  const now = until(lastDay());
  return [el("h1", {}, "Members"), el("div", { class: "columns" }, el("div", { class: "wide" }, el("table", {}, el("thead", {}, el("tr", {}, ["Name", "Saved", "Owes"].map((t) => el("th", {}, t)))), el("tbody", {}, now.people.map((p) => el("tr", {}, el("td", {}, el("a", { href: `#member-${p.id}` }, p.name)), el("td", {}, m.money(p.saved)), el("td", {}, p.loan ? m.money(p.loan.owed) : "")))), el("tfoot", {}, el("tr", {}, el("td", {}, `${now.people.length} members`), el("td", {}, m.money(now.saved)), el("td", {}, m.money(now.owed)))))), el("div", { class: "side" }, group.closed ? null : addMember()))];
}

function memberPage(id) {
  const now = until(lastDay()), p = now.people.find((x) => x.id === id);
  if (!p) return membersPage();
  const entries = group.entries.filter((e) => e.member === id).sort((a, b) => b.day.localeCompare(a.day) || b.id - a.id);
  return [el("h1", {}, p.name), p.phone && el("p", {}, p.phone), figures([m.money(p.saved), "Saved"], [m.money(p.loan?.owed ?? 0), p.loan ? `Owes, to pay by ${m.nice(p.loan.due)}` : "Owes"], [m.money(p.fines), "Fines paid"]),
    p.loan && el("p", {}, `Loan of ${m.money(p.loan.amount)} from ${m.nice(p.loan.day)}. Interest so far: ${m.money(p.loan.interest)}. Of the loan itself, ${m.money(p.loan.left)} is left.`),
    el("div", { class: "row" }, el("button", { onclick: () => print() }, "Print")), entries.length ? el("ul", {}, entries.map((e) => entryRow(e, false))) : el("p", {}, "No entries yet.")];
}

function loansPage() {
  const now = until(lastDay()), all = now.people.flatMap((p) => p.loans.map((l) => ({ ...l, who: p.name, member: p.id }))), open = all.filter((l) => l.owed).sort((a, b) => a.due.localeCompare(b.due)), paid = all.filter((l) => !l.owed).sort((a, b) => b.paid.localeCompare(a.paid));
  const r = group.rules;
  return [el("h1", {}, "Loans"), el("p", {}, `${r.rate / 100}% interest for every month that has begun, on what is left of the loan. Interest is never charged on interest. Up to ${r.times} times the savings, for ${r.months} months.`), figures([m.money(now.owed), "To come back"], [m.money(now.interest), "Interest so far this year"]),
    el("h2", {}, "Open"), open.length ? el("ul", {}, open.map((l) => el("li", {}, el("div", {}, el("a", { href: `#member-${l.member}` }, l.who), el("small", { class: l.late ? "bad" : null }, `${m.money(l.amount)} on ${m.nice(l.day)}. ${l.late ? "Late since" : "To pay by"} ${m.nice(l.due)}`)), el("b", {}, m.money(l.owed))))) : el("p", {}, "No open loans."),
    paid.length ? [el("h2", {}, "Paid back"), el("ul", {}, paid.map((l) => el("li", {}, el("div", {}, l.who, el("small", {}, `Paid back on ${m.nice(l.paid)}. Interest ${m.money(l.interest)}`)), el("b", {}, m.money(l.amount)))))] : null];
}

let shareDay = null;
function sharePage() {
  const day = group.closed?.day ?? (shareDay && shareDay >= lastDay() ? shareDay : lastDay()), s = group.closed ?? m.shareOut(group, day), by = group.rules.share === "savings" ? "in step with what each person saved" : "by what each person saved, and for how long";
  const short = s.lines.filter((l) => l.pay < 0);
  return [el("h1", {}, group.closed ? `Shared out on ${m.nice(day)}` : "Share out"), group.closed ? null : el("label", { class: "day no-print" }, "On this day", el("input", { type: "date", value: day, min: lastDay(), onchange: (e) => { if (m.isDay(e.target.value)) { shareDay = e.target.value; show(); } } })),
    figures([m.money(s.box), "In the box to share"], [m.money(s.profit), s.profit < 0 ? "Loss this year" : "Profit this year"]), el("p", {}, `The profit is the interest and the fines, less the group's expenses. It is divided ${by}. What a member still owes is taken off.`),
    el("div", { class: "wide" }, el("table", {}, el("thead", {}, el("tr", {}, ["Name", "Gets", "Saved", "Profit", "Still owes"].map((t) => el("th", {}, t)))), el("tbody", {}, s.lines.map((l) => el("tr", {}, el("td", {}, l.name), el("td", { class: l.pay < 0 ? "bad" : null }, el("b", {}, m.money(l.pay))), el("td", {}, m.money(l.saved)), el("td", {}, m.money(l.profit)), el("td", {}, l.owed ? m.money(-l.owed) : "")))),
      el("tfoot", {}, el("tr", {}, el("td", {}, "Together"), ["pay", "saved", "profit", "owed"].map((k) => el("td", {}, m.money(s.lines.reduce((t, l) => t + (k === "owed" ? -l[k] : l[k]), 0)))))))),
    short.length ? el("p", { class: "bad" }, `${short.map((l) => l.name).join(", ")} must pay the difference before the group can share out.`) : null,
    el("div", { class: "row" }, el("button", { onclick: () => print() }, "Print"), group.closed
      ? [el("button", { class: "main", onclick: () => dialog("Start the next year?", [el("p", {}, "The members stay. Savings start at zero, and this year is kept."), input("First day", { name: "start", type: "date", value: day, min: day, required: true })], "Start", (d) => { const next = m.nextYear(group, d.start); meeting = today() < d.start ? d.start : today(); goTo("meeting"); keep(next, "The new year has started."); }) }, "Start the next year"), el("button", { onclick: () => keep(m.reopen(group), "The year is open again.") }, "Open this year again")]
      : el("button", { class: "main", onclick: () => dialog("Share out and close the year?", [el("p", {}, `${m.money(s.box)} leaves the box on ${m.nice(day)}. After this, nothing can be added to this year.`)], "Close the year", () => keep(m.close(group, day), "The year is closed. Print the list and let everyone sign.")) }, "Close the year"))];
}

function groupPage() {
  const r = group.rules;
  const rules = form({ class: "begin" }, [el("h2", {}, "Rules"), input("Interest each month, in percent", { name: "rate", inputmode: "decimal", value: r.rate / 100, required: true }), input("A loan can be this many times the savings", { name: "times", type: "number", min: 1, max: 20, value: r.times, required: true }), input("Months to pay back", { name: "months", type: "number", min: 1, max: 24, value: r.months, required: true }), select("Divide the profit", "share", [["savings", "By savings"], ["time", "By savings and time"]], r.share)], "Save the rules", (d) => {
    if (!/^\d{1,2}([.,]\d{1,2})?$/.test(d.rate.trim())) throw new m.Problem("Write the interest like 10 or 2.5");
    keep(m.setRules(group, { rate: Math.round(Number(d.rate.replace(",", ".")) * 100), times: Number(d.times), months: Number(d.months), share: d.share }), "The rules are saved.");
  });
  return [el("h1", {}, group.name), el("p", {}, `This year started on ${m.nice(group.start)}.`), el("h2", {}, "Keep a copy"), el("p", {}, "If this phone is lost, the book is lost. Save a copy after every meeting and send it to a second person in the group."),
    el("div", { class: "row" }, el("button", { class: "main", onclick: saveCopy }, "Save a copy"), openCopy()), group.closed ? null : rules,
    group.years.length ? [el("h2", {}, "Earlier years"), el("ul", {}, group.years.toReversed().map((y) => el("li", {}, el("div", {}, `${m.nice(y.start)} ${y.start.slice(0, 4)} to ${m.nice(y.closed.day)} ${y.closed.day.slice(0, 4)}`, el("small", {}, `Profit ${m.money(y.closed.profit)}`)), el("b", {}, m.money(y.closed.box)))))] : null];
}

function saveCopy() {
  const url = URL.createObjectURL(new Blob([JSON.stringify(group)], { type: "application/json" }));
  el("a", { href: url, download: `village-bank-${today()}.json` }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  say("The copy is saved on this device.");
}
const openCopy = () => el("label", { class: "file" }, "Open a copy", el("input", { type: "file", accept: ".json,application/json", onchange: async (e) => {
  const file = e.target.files[0]; e.target.value = "";
  if (!file) return;
  try {
    if (file.size > 5_000_000) throw new m.Problem("This file is too large");
    let data; try { data = JSON.parse(await file.text()); } catch { throw new m.Problem("This file is not a saved group, or it is damaged"); }
    const next = m.check(data), go = () => { leaveSample(); keep(next, `${next.name} is open.`); };
    if (group && !sample) dialog("Replace the group on this device?", [el("p", {}, `${group.name} has ${group.entries.length} entries. The copy of ${next.name} has ${next.entries.length}. Save a copy of the first one if you still need it.`)], "Replace", go); else go();
  } catch (x) { say(x.message); }
} }));

function beginPage() {
  return [el("div", { class: "begin" }, el("h1", {}, "The book of your savings group"), el("p", {}, "Write down savings, loans and fines at each meeting. At the end of the year it works out what everyone gets, to the last ngwee."), el("div", { class: "row" }, el("button", { onclick: () => { sample = true; group = example(today()); meeting = today(); goTo("meeting"); show(); } }, "See an example"), openCopy()),
    form({}, [input("Name of the group", { name: "name", required: true, maxlength: 60 }), input("First day of the year", { name: "start", type: "date", value: today(), required: true }), el("p", {}, "It starts with 10% interest a month and loans up to 3 times the savings. You can change this under Group.")], "Start", (d) => { meeting = today() < d.start ? d.start : today(); goTo("members"); keep(m.newGroup(d), "Now add the members."); }))];
}

// ---- showing ------------------------------------------------------------------------------

function show() {
  const hash = location.hash.slice(1), id = hash.match(/^member-(\d+)$/)?.[1], pages = { meeting: meetingPage, members: membersPage, loans: loansPage, share: sharePage, group: groupPage }, page = Object.hasOwn(pages, hash) ? hash : "meeting";
  document.querySelector("#example").hidden = !sample; nav.hidden = !group;
  document.querySelector("#name").textContent = group?.name ?? "Isla Village Bank";
  for (const a of nav.children) a.hash === `#${id ? "members" : page}` ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current");
  if (group && meeting < group.start) meeting = group.start;
  main.replaceChildren(...(!group ? beginPage() : id ? memberPage(Number(id)) : pages[page]()).flat(9).filter(Boolean));
}
const leaveSample = () => { sample = false; };
document.querySelector("#leave").addEventListener("click", () => { leaveSample(); group = load(); meeting = today(); show(); });
addEventListener("hashchange", () => { say(""); show(); scrollTo(0, 0); main.focus(); });
addEventListener("popstate", show);
addEventListener("storage", (e) => { if (e.key === KEEP && !sample) { group = load(); show(); say("The group was changed in another window."); } });
group = load();
show();
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
