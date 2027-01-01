import assert from "node:assert/strict";
import { test } from "node:test";
import * as m from "../web/model.js";

const K = (n) => Math.round(n * 100);
const group = (rules = {}) => ["Ruth", "Moses", "Grace"].reduce((g, name) => m.addMember(g, { name }), m.newGroup({ name: "Test group", start: "2027-01-01", rules: { ...m.RULES, ...rules } }));
const add = (g, day, kind, member, amount, note) => m.record(g, [{ day, kind, member, amount: K(amount), note }]);
const person = (g, id, day) => m.play(g, day).people.find((p) => p.id === id);
const says = (f, pattern) => assert.throws(f, (e) => e instanceof m.Problem && pattern.test(e.message) || assert.fail(e.stack));

test("amounts and days", () => {
  assert.deepEqual(["150", "150.5", "K1,250.05", "0.01"].map(m.toNgwee), [15000, 15050, 125005, 1]);
  for (const t of ["", "0", "-4", "1.234", "1e3", "abc"]) says(() => m.toNgwee(t), /amount/);
  assert.equal(m.addMonths("2027-01-31", 1), "2027-02-28");
  assert.equal(m.addMonths("2027-01-31", 2), "2027-03-31");
  assert.equal(m.addMonths("2027-11-30", 3), "2028-02-29");
  assert.ok(!m.isDay("2027-02-30") && !m.isDay("2027-2-3") && !m.isDay("2027-13-01") && m.isDay("2028-02-29"));
});

test("a loan costs interest for every month that has begun", () => {
  let g = add(group(), "2027-01-05", "save", 1, 500);
  g = add(g, "2027-01-05", "save", 2, 1000);
  g = add(g, "2027-01-05", "loan", 1, 1000);
  assert.equal(person(g, 1, "2027-01-05").loan.owed, K(1100));
  assert.equal(person(g, 1, "2027-02-05").loan.owed, K(1100), "paying on the last day is in time");
  assert.equal(person(g, 1, "2027-02-06").loan.owed, K(1200));
  g = add(g, "2027-02-05", "repay", 1, 600); // K100 interest and K500 of the loan
  assert.deepEqual([person(g, 1, "2027-02-05").loan.left, person(g, 1, "2027-02-06").loan.owed], [K(500), K(550)]);
  assert.equal(person(g, 1, "2027-04-05").loan.late, false);
  assert.equal(person(g, 1, "2027-04-06").loan.late, true);
  says(() => add(g, "2027-02-20", "repay", 1, 550.01), /owes only K550.00/);
  g = add(g, "2027-02-20", "repay", 1, 550);
  assert.equal(person(g, 1, "2027-12-01").loan, null);
  assert.equal(m.play(g, "2027-12-01").interest, K(150));
});

test("interest is not charged on interest", () => {
  let g = add(group(), "2027-01-05", "save", 1, 1000);
  g = add(g, "2027-01-05", "loan", 1, 1000);
  assert.equal(person(g, 1, "2027-06-05").loan.owed, K(1500));
});

test("limits: savings, one loan, money in the box", () => {
  let g = add(group(), "2027-01-05", "save", 1, 100);
  says(() => add(g, "2027-01-05", "loan", 1, 300.01), /up to K300.00/);
  says(() => add(g, "2027-01-05", "loan", 1, 300), /not enough money in the box.*K200.00/);
  g = add(g, "2027-01-05", "save", 2, 400);
  g = add(g, "2027-01-06", "loan", 1, 300);
  says(() => add(g, "2027-01-07", "loan", 1, 1), /still has a loan/);
  says(() => add(g, "2027-01-07", "repay", 2, 1), /no loan/);
  says(() => add(g, "2027-01-07", "spend", null, 201), /not enough/);
  says(() => add(g, "2026-12-31", "save", 1, 1), /year starts/);
  says(() => add(g, "2027-01-07", "save", 9, 1), /member/);
});

test("an earlier entry or a cancelled one can't break a later day", () => {
  let g = add(group(), "2027-01-05", "save", 1, 500);
  g = add(g, "2027-02-05", "loan", 1, 400);
  says(() => m.cancel(g, 1, "Wrong amount"), /up to K0.00/);
  says(() => add(g, "2027-01-20", "spend", null, 200), /5 February.*K100.00/);
  const after = m.cancel(g, 2, "Not taken");
  assert.equal(m.play(after, "2027-02-05").box, K(500));
  assert.equal(after.entries.length, 2);
  says(() => m.cancel(after, 2, "Again"), /already/);
  says(() => m.cancel(g, 2, ""), /reason/);
});

test("a meeting is saved as a whole, or not at all", () => {
  const g = group();
  says(() => m.record(g, [{ day: "2027-01-05", kind: "save", member: 1, amount: K(100) }, { day: "2027-01-05", kind: "repay", member: 2, amount: K(50) }]), /no loan/);
  assert.equal(g.entries.length, 0);
});

test("dividing loses nothing", () => {
  assert.deepEqual(m.divide(100, [1n, 1n, 1n]), [34, 33, 33]);
  assert.deepEqual(m.divide(-100, [1n, 1n, 1n]), [-34, -33, -33]);
  assert.deepEqual(m.divide(0, [1n, 2n]), [0, 0]);
  assert.deepEqual(m.divide(5, [0n, 0n]), [0, 0]);
});

test("sharing out by savings, less what is owed", () => {
  let g = group();
  for (const [id, n] of [[1, 1000], [2, 2000], [3, 1000]]) g = add(g, "2027-01-05", "save", id, n);
  g = add(g, "2027-06-01", "loan", 3, 500);
  g = add(g, "2027-06-10", "fine", 2, 20);
  g = add(g, "2027-06-10", "spend", null, 30, "Book and pens");
  const s = m.shareOut(g, "2027-06-30"); // profit: 50 interest + 20 - 30 = 40
  assert.deepEqual(s.lines.map((l) => l.pay), [K(1010), K(2020), K(1010) - K(550)]);
  assert.equal(s.lines.reduce((t, l) => t + l.pay, 0), s.box);
  says(() => m.shareOut(g, "2027-06-09"), /up to 10 June/);
});

test("sharing by time gives more to those who saved early", () => {
  let g = group({ share: "time" });
  g = add(g, "2027-01-01", "save", 1, 1000);
  g = add(g, "2027-01-10", "save", 2, 1000);
  g = add(g, "2027-01-10", "fine", 2, 110);
  const [a, b, c] = m.shareOut(g, "2027-01-10").lines;
  assert.deepEqual([a.profit, b.profit, c.profit], [K(100), K(10), 0]);
});

test("closing needs debts that fit, then the next year starts empty", () => {
  let g = add(group(), "2027-01-05", "save", 1, 100);
  says(() => m.close(group(), "2027-01-05"), /no savings/);
  g = add(g, "2027-01-05", "save", 2, 900);
  g = add(g, "2027-01-05", "loan", 1, 300);
  says(() => m.close(g, "2027-01-30"), /Ruth owes/);
  g = m.close(add(g, "2027-01-30", "repay", 1, 330), "2027-01-31");
  says(() => add(g, "2027-02-01", "save", 1, 1), /closed/);
  assert.equal(m.play(m.reopen(g), "2027-01-31").box, K(1030));
  const next = m.nextYear(g, "2027-02-01");
  assert.deepEqual([next.entries.length, next.members.length, next.years.length], [0, 3, 1]);
  m.check(JSON.parse(JSON.stringify(next)));
});

test("rules: interest is fixed once there are loans", () => {
  let g = add(group(), "2027-01-05", "save", 1, 100);
  g = m.setRules(g, { rate: 500 });
  g = add(g, "2027-01-05", "loan", 1, 100);
  says(() => m.setRules(g, { rate: 1000 }), /can't change/);
  says(() => m.setRules(group(), { rate: 9000 }), /50 percent/);
  says(() => m.addMember(g, { name: "ruth " }), /already/);
});

test("a changed or foreign file is refused", () => {
  let g = m.close(add(group(), "2027-01-05", "save", 1, 100), "2027-01-31");
  const change = (f) => { const c = JSON.parse(JSON.stringify(g)); f(c); return c; };
  for (const f of [(c) => (c.version = 2), (c) => (c.entries[0].amount = 1.5), (c) => (c.entries[0].amount = 99), (c) => (c.closed.lines[0].pay += 1), (c) => (c.members[1].id = 1), (c) => (c.entries[0].kind = "toString"), (c) => (c.years = [{}]), (c) => delete c.rules]) assert.throws(() => m.check(change(f)), m.Problem);
  for (const v of [null, [], "x", {}]) assert.throws(() => m.check(v), m.Problem);
});

test("400 random years: the box always equals what everyone gets", () => {
  let seed = 11, loans = 0;
  const r = (n) => (seed = (seed * 48271) % 2147483647) % n;
  for (let i = 0; i < 400; i++) {
    let g = group({ rate: [0, 333, 500, 1000][r(4)], share: ["savings", "time"][r(2)] }), day = "2027-01-01";
    for (let n = 0; n < 25; n++) {
      if (r(2)) day = m.addMonths(day, r(2)).slice(0, 8) + String(1 + r(28)).padStart(2, "0") > day ? m.addMonths(day, 1) : day;
      const kind = ["save", "save", "repay", "fine", "loan", "spend"][r(6)];
      try { g = m.record(g, [{ day, kind, member: 1 + r(3), amount: 1 + r(kind === "save" ? 90_000 : 40_000) }]); loans += kind === "loan"; } catch (e) { if (!(e instanceof m.Problem)) throw e; }
    }
    const end = m.addMonths(day, r(4)), s = m.shareOut(g, end), now = m.play(g, end);
    if (!now.saved) continue;
    assert.equal(s.lines.reduce((t, l) => t + l.pay, 0), now.box);
    assert.ok(now.box >= 0 && now.people.every((p) => !p.loan || p.loan.left >= 0 && p.loan.owed >= p.loan.left));
  }
  assert.ok(loans > 200, `${loans} loans`);
});

test("the example works on any day of the year", async () => {
  const { example } = await import("../web/example.js");
  for (let d = Date.UTC(2027, 0, 1); d < Date.UTC(2028, 2, 2); d += 86_400_000) {
    const day = new Date(d).toISOString().slice(0, 10), g = example(day), s = m.shareOut(g, day);
    assert.equal(s.lines.reduce((t, l) => t + l.pay, 0), s.box, day);
  }
});
