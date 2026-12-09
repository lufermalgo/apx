import assert from "node:assert/strict";
import { test } from "node:test";
import { type GoalActor, type GoalStatus, type ProjectGoal, ProjectGoalInput } from "@apx/protocol";
import { type GoalDraft, goalChange } from "./goals.ts";

const AT = new Date("2026-12-08T12:00:00Z");
const LATER = new Date("2027-04-01T00:00:00Z");

const draft = (over: Partial<GoalDraft> = {}): GoalDraft =>
  ProjectGoalInput.parse({
    class: "achievement",
    statement: "Tickets for three to Madrid, bought before March",
    ends_at: "2027-03-01T00:00:00Z",
    status: "draft",
    criteria: [
      { id: "fare", text: "A direct fare under the price", source: "apx_check" },
      { id: "bought", text: "The owner bought the tickets", source: "owner_action" },
    ],
    ...over,
  });

/** A stored goal in `status`, as APX would have it. */
function stored(status: GoalStatus, over: Partial<GoalDraft> = {}): ProjectGoal {
  const r = goalChange(undefined, draft({ status: "draft", ...over }), "owner", AT);
  assert.ok("goal" in r && r.goal);
  return { ...r.goal, status };
}
const moved = (before: ProjectGoal | undefined, next: GoalDraft, actor: GoalActor, at = AT) => {
  const r = goalChange(before, next, actor, at);
  return "refused" in r ? r.refused : "ok";
};
const met = (g: GoalDraft | ProjectGoal) => g.criteria.map((c) => ({ ...c, status: "met" as const }));

test("an agent never marks a goal achieved, even with every criterion met", () => {
  const goal = stored("active");
  const r = moved(goal, draft({ status: "achieved", criteria: met(goal) }), "agent");
  assert.match(r, /never marks a goal achieved/);
  assert.match(r, /d-308/);
});

test("an agent never marks a criterion met, so it cannot get there one criterion at a time", () => {
  const goal = stored("active");
  const one = goal.criteria.map((c, i) => (i === 0 ? { ...c, status: "met" as const } : c));
  assert.match(moved(goal, draft({ status: "active", criteria: one }), "agent"), /never marks a criterion met/);
});

test("an agent drafts, flags a risk and marks a criterion blocked, and nothing more", () => {
  assert.equal(moved(undefined, draft(), "agent"), "ok");
  assert.equal(moved(stored("draft"), draft({ statement: "Tickets for four" }), "agent"), "ok");
  const goal = stored("active");
  assert.equal(moved(goal, draft({ status: "at_risk", status_note: "No direct fare yet" }), "agent"), "ok");
  const blocked = goal.criteria.map((c, i) => (i === 0 ? { ...c, status: "blocked" as const } : c));
  assert.equal(moved(goal, draft({ status: "active", criteria: blocked }), "agent"), "ok");
  for (const [from, to] of [
    ["draft", "agreed"],
    ["agreed", "active"],
    ["active", "paused"],
    ["active", "abandoned"],
    ["at_risk", "active"],
  ] as const)
    assert.notEqual(moved(stored(from), draft({ status: to }), "agent"), "ok", `${from} → ${to}`);
  assert.match(moved(goal, draft({ status: "active", statement: "Tickets for four" }), "agent"), /once it is agreed/);
  assert.match(moved(goal, draft({ status: "active", routines: ["r_1"] }), "agent"), /kept by APX/);
  const r = goalChange(goal, undefined, "agent", AT);
  assert.ok("refused" in r);
});

test("APX marks it achieved only with every criterion met, and the owner's action only by the owner", () => {
  const goal = stored("active");
  assert.match(moved(goal, draft({ status: "achieved" }), "apx"), /every criterion is met/);
  assert.match(moved(goal, draft({ status: "active", criteria: met(goal) }), "apx"), /owner's to confirm/);
  const owner = goalChange(goal, draft({ status: "active", criteria: met(goal) }), "owner", AT);
  assert.ok("goal" in owner && owner.goal);
  assert.equal(moved(owner.goal, draft({ status: "achieved", criteria: met(goal) }), "apx"), "ok");
});

test("a maintenance goal is never achieved, not even by the owner", () => {
  const goal = stored("active", { class: "maintenance", ends_at: undefined, review_every: 30 });
  const next = draft({ class: "maintenance", ends_at: undefined, review_every: 30, status: "achieved" });
  assert.match(moved(goal, next, "owner"), /maintenance goal is never achieved/);
});

test("a goal expires only past its end, and is extended only to a new end", () => {
  const goal = stored("active");
  assert.match(moved(goal, draft({ status: "expired" }), "apx"), /once its end has passed/);
  const expired = goalChange(goal, draft({ status: "expired" }), "apx", LATER);
  assert.ok("goal" in expired && expired.goal);
  assert.match(moved(expired.goal, draft({ status: "active" }), "owner", LATER), /new end in the future/);
  const later = draft({ status: "active", ends_at: "2027-06-01T00:00:00Z" });
  assert.equal(moved(expired.goal, later, "owner", LATER), "ok");
});

test("the owner agrees, pauses, abandons, reopens and removes it", () => {
  assert.equal(moved(stored("draft"), draft({ status: "agreed" }), "owner"), "ok");
  assert.equal(moved(stored("active"), draft({ status: "paused" }), "owner"), "ok");
  assert.equal(moved(stored("paused"), draft({ status: "abandoned" }), "owner"), "ok");
  assert.equal(moved(stored("achieved"), draft({ status: "active" }), "owner"), "ok");
  assert.match(moved(stored("abandoned"), draft({ status: "active" }), "owner"), /does not go/);
  assert.deepEqual(goalChange(stored("active"), undefined, "owner", AT), { goal: undefined });
});

test("a finished goal is replaced by a new draft, which anyone may start", () => {
  const r = goalChange(stored("achieved"), draft({ statement: "Hotel in Madrid" }), "agent", LATER);
  assert.ok("goal" in r && r.goal);
  assert.equal(r.goal.created_at, LATER.toISOString());
  assert.equal(r.goal.status_by, "agent");
});

test("APX stamps who moved it and when each criterion was met; a caller cannot", () => {
  const goal = stored("active");
  const r = goalChange(goal, draft({ status: "active", criteria: met(goal) }), "owner", LATER);
  assert.ok("goal" in r && r.goal);
  assert.equal(r.goal.created_at, goal.created_at);
  assert.equal(r.goal.updated_at, LATER.toISOString());
  assert.equal(r.goal.status_since, goal.status_since, "the status did not move");
  assert.deepEqual(
    r.goal.criteria.map((c) => [c.met_at, c.met_by]),
    [
      [LATER.toISOString(), "owner"],
      [LATER.toISOString(), "owner"],
    ],
  );
  const again = goalChange(r.goal, draft({ status: "achieved", criteria: met(goal) }), "apx", AT);
  assert.ok("goal" in again && again.goal);
  assert.equal(again.goal.criteria[0]?.met_at, LATER.toISOString(), "a met criterion keeps its first stamp");
  assert.equal(again.goal.status_by, "apx");
  assert.equal(again.goal.status_since, AT.toISOString());
  const forged = { ...draft({ status: "active" }), created_at: "2000-01-01T00:00:00Z", status_by: "apx" as const };
  const kept = goalChange(goal, forged, "owner", LATER);
  assert.ok("goal" in kept && kept.goal);
  assert.equal(kept.goal.created_at, goal.created_at, "a caller's stamps are dropped");
  assert.equal(kept.goal.status_by, goal.status_by);
});
