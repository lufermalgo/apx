// What the overview's goal card shows of a project's goal (DECISIONS.md#d-308): read-only, from the project the core
// already sent, so the owner sees how it goes without asking.
import type { GoalStatus, ProjectGoal } from "@apx/protocol";

type GoalTone = "neutral" | "brand" | "info" | "warning" | "danger";
const TONE: Record<GoalStatus, GoalTone> = {
  draft: "neutral",
  agreed: "info",
  active: "brand",
  at_risk: "warning",
  achieved: "brand",
  expired: "danger",
  paused: "neutral",
  abandoned: "neutral",
};
const DAY = 86_400_000;

export type GoalView = {
  status: GoalStatus;
  tone: GoalTone;
  /** The phase running now: the first that has not ended. */
  phase?: { name: string; until: string } | undefined;
  /** When it ends (an achievement) or is next reviewed with the owner (maintenance). */
  next?: { kind: "ends" | "review"; at: string } | undefined;
  criteria: { id: string; text: string; state: "met" | "blocked" | "pending"; owner: boolean; met_at?: string }[];
  met: number;
};

export function goalView(goal: ProjectGoal, now: Date): GoalView {
  const phase = goal.phases?.find((p) => Date.parse(p.until) > now.getTime());
  const reviewFrom = goal.reviewed_at ?? goal.created_at;
  const next =
    goal.class === "maintenance" && goal.review_every
      ? { kind: "review" as const, at: new Date(Date.parse(reviewFrom) + goal.review_every * DAY).toISOString() }
      : goal.ends_at
        ? { kind: "ends" as const, at: goal.ends_at }
        : undefined;
  const criteria = goal.criteria.map((c) => ({
    id: c.id,
    text: c.text,
    state: c.status,
    owner: c.source === "owner_action",
    ...(c.met_at ? { met_at: c.met_at } : {}),
  }));
  return {
    status: goal.status,
    tone: TONE[goal.status],
    phase: phase && { name: phase.name, until: phase.until },
    next,
    criteria,
    met: criteria.filter((c) => c.state === "met").length,
  };
}
