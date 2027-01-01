// An invented group. The days follow the calendar, so the example always looks current.
import { RULES, addMember, addMonths, newGroup, record } from "./model.js";

export function example(today) {
  const at = (ago, day) => { const d = `${addMonths(`${today.slice(0, 8)}01`, -ago).slice(0, 8)}${day}`; return d < today ? d : today; };
  let g = newGroup({ name: "Tiyende Pamodzi Savings Group", start: at(5, "01"), rules: RULES });
  for (const name of ["Ruth Tembo", "Moses Zulu", "Natasha Phiri", "Joseph Mumba", "Grace Banda", "Peter Kafwimbi", "Ireen Chanda", "Mwila Phiri"]) g = addMember(g, { name });
  const K = 100, plan = [[500, 300, 400, 200, 600, 300, 250, 400], [500, 300, 400, 200, 600, 300, 250, 400], [500, 350, 400, 0, 600, 300, 300, 400], [500, 350, 500, 200, 700, 0, 300, 400], [500, 350, 500, 250, 700, 300, 300, 450]];
  const more = [
    [["loan", 2, 900, "Stock for the shop"]],
    [["repay", 2, 490], ["loan", 5, 1500, "Maize seed and fertiliser"], ["loan", 7, 600, "School fees"], ["fine", 4, 20, "Came late"]],
    [["repay", 2, 550], ["repay", 7, 360], ["fine", 4, 50, "Did not save this month"]],
    [["repay", 5, 950], ["loan", 4, 1200, "Roof repair"], ["spend", null, 85, "Record book and pens"], ["fine", 6, 50, "Did not save this month"]],
    [["repay", 5, 825], ["repay", 4, 320], ["loan", 1, 2500, "Chicken house"]],
  ];
  plan.forEach((saves, n) => {
    const day = at(5 - n, "05");
    g = record(g, [...saves.flatMap((k, i) => k ? [{ day, kind: "save", member: i + 1, amount: k * K }] : []), ...more[n].map(([kind, member, k, note]) => ({ day, kind, member, amount: k * K, note }))]);
  });
  return g;
}
