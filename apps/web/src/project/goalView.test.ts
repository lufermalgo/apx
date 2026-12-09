import assert from "node:assert/strict";
import { test } from "node:test";
import type { ProjectGoal } from "@apx/protocol";
import { goalView } from "./goalView.ts";

const goal = (over: Partial<ProjectGoal> = {}): ProjectGoal => ({
  class: "achievement",
  statement: "Tickets for three to Madrid",
  ends_at: "2027-03-01T00:00:00.000Z",
  limits: [],
  status: "active",
  status_since: "2026-12-01T00:00:00.000Z",
  status_by: "owner",
  created_at: "2026-12-01T00:00:00.000Z",
  updated_at: "2026-12-01T00:00:00.000Z",
  criteria: [
    { id: "fare", text: "A direct fare", source: "apx_check", status: "met", met_at: "2026-12-05T00:00:00.000Z" },
    { id: "bought", text: "Tickets bought", source: "owner_action", status: "pending" },
    { id: "seats", text: "Seats together", source: "apx_check", status: "blocked" },
  ],
  ...over,
});
const NOW = new Date("2026-12-08T12:00:00Z");

test("an achievement shows its end, the phase running now and each criterion's state", () => {
  const phases = [
    { name: "Close watch", until: "2026-12-02T00:00:00.000Z" },
    { name: "Daily watch", until: "2027-02-01T00:00:00.000Z" },
  ];
  const v = goalView(goal({ phases }), NOW);
  assert.deepEqual(v.next, { kind: "ends", at: "2027-03-01T00:00:00.000Z" });
  assert.equal(v.phase?.name, "Daily watch", "the phase that ended is past");
  assert.deepEqual(
    v.criteria.map((c) => [c.state, c.owner]),
    [
      ["met", false],
      ["pending", true],
      ["blocked", false],
    ],
  );
  assert.equal(v.met, 1);
  assert.equal(v.tone, "brand");
});

test("a maintenance goal shows its next review with the owner, counted from the last one", () => {
  const v = goalView(
    goal({ class: "maintenance", ends_at: undefined, review_every: 30, reviewed_at: "2026-12-01T00:00:00.000Z" }),
    NOW,
  );
  assert.deepEqual(v.next, { kind: "review", at: "2026-12-31T00:00:00.000Z" });
  assert.equal(goalView(goal({ status: "at_risk" }), NOW).tone, "warning");
});
