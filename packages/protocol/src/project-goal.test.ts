import assert from "node:assert/strict";
import { test } from "node:test";
import { ProjectGoalInput } from "./domain-projects.ts";

const trip = {
  class: "achievement",
  statement: "Tickets for three, Medellín–Madrid direct, bought before March",
  ends_at: "2027-03-01T00:00:00Z",
  status: "draft",
  criteria: [
    { id: "fare", text: "A direct fare under the price, with date change", source: "apx_check" },
    { id: "bought", text: "The owner bought the tickets", source: "owner_action" },
  ],
} as const;
const issues = (v: unknown) => {
  const r = ProjectGoalInput.safeParse(v);
  return r.success ? [] : r.error.issues.map((i) => i.message);
};

test("a goal the owner can agree reads with its defaults", () => {
  const g = ProjectGoalInput.parse(trip);
  assert.deepEqual(g.limits, []);
  assert.equal(g.criteria[0]?.status, "pending");
});

test("an achievement needs its end and a maintenance goal its review", () => {
  const { ends_at: _, ...open } = trip;
  assert.deepEqual(issues(open), ["an achievement needs ends_at"]);
  assert.deepEqual(issues({ ...trip, class: "maintenance" }), ["a maintenance goal needs review_every"]);
  assert.deepEqual(issues({ ...open, class: "maintenance", review_every: 30 }), []);
});

test("two to five criteria, each with its own id", () => {
  assert.equal(issues({ ...trip, criteria: [trip.criteria[0]] }).length, 1);
  const six = Array.from({ length: 6 }, (_, i) => ({ id: `c${i}`, text: "x", source: "apx_check" }));
  assert.equal(issues({ ...trip, criteria: six }).length, 1);
  assert.deepEqual(issues({ ...trip, criteria: [trip.criteria[0], trip.criteria[0]] }), [
    "criterion id fare is repeated",
  ]);
});

test("only a criterion APX checks carries a check, and a closed task is no check", () => {
  const owner = { ...trip.criteria[1], check: { kind: "date", at: "2027-01-01T00:00:00Z" } };
  assert.deepEqual(issues({ ...trip, criteria: [trip.criteria[0], owner] }), [
    "only an apx_check criterion has a check",
  ]);
  const task = { ...trip.criteria[0], check: { kind: "task_done", task: "t_1" } };
  assert.equal(issues({ ...trip, criteria: [task, trip.criteria[1]] }).length, 1);
});

test("phases go in order and end inside the goal", () => {
  const phase = (until: string) => ({ name: "watch", until });
  assert.deepEqual(issues({ ...trip, phases: [phase("2026-12-02T00:00:00Z"), phase("2027-02-01T00:00:00Z")] }), []);
  assert.deepEqual(issues({ ...trip, phases: [phase("2027-02-01T00:00:00Z"), phase("2026-12-02T00:00:00Z")] }), [
    "phases go in order of their end",
  ]);
  assert.deepEqual(issues({ ...trip, phases: [phase("2027-04-01T00:00:00Z")] }), ["a phase ends after the goal"]);
});

test("a goal read back with what APX stamped still reads, so it can be changed and sent again", () => {
  const met = { ...trip.criteria[0], status: "met", met_at: "2026-12-05T00:00:00Z", met_by: "apx" };
  const read = { ...trip, status_by: "owner", status_since: "2026-12-01T00:00:00Z", criteria: [met, trip.criteria[1]] };
  assert.deepEqual(issues(read), []);
  assert.equal(issues({ ...trip, owner_notes: "x" }).length, 1, "anything else is still refused");
});
