// Who may change a project's goal, and how (DECISIONS.md#d-308). An agent drafts it, flags it at risk and marks a
// criterion blocked; it never agrees, pauses, ends or achieves it, and never marks a criterion met: only the owner or a
// fact APX checks itself does. commitment_settle says "Never decide it yourself" to the model; this says it in code.
import type { GoalActor, GoalCriterion, GoalStatus, ProjectGoal, ProjectGoalInput } from "@apx/protocol";
import type { z } from "zod";

/** A goal as a caller sends it, once read; whatever it says of APX's stamps is dropped. */
export type GoalDraft = z.output<typeof ProjectGoalInput>;
export type GoalChange = { goal: ProjectGoal | undefined } | { refused: string };

const WHY = "(DECISIONS.md#d-308)";
const FINISHED: readonly GoalStatus[] = ["achieved", "abandoned", "expired"];
const ALL: readonly GoalActor[] = ["owner", "apx", "agent"];
const OWNER: readonly GoalActor[] = ["owner"];
const OWNER_APX: readonly GoalActor[] = ["owner", "apx"];

/** Status moves and who makes each; "none" is no goal yet. Staying in a status is checked by what changes in it. */
const MOVES: Readonly<Record<string, readonly GoalActor[]>> = {
  "none>draft": ALL,
  "none>agreed": OWNER,
  "none>active": OWNER,
  "draft>agreed": OWNER,
  "agreed>draft": OWNER,
  "agreed>active": OWNER_APX,
  "active>at_risk": ALL,
  "at_risk>active": OWNER_APX,
  "active>paused": OWNER_APX,
  "at_risk>paused": OWNER_APX,
  "paused>active": OWNER,
  "active>achieved": OWNER_APX,
  "at_risk>achieved": OWNER_APX,
  "active>expired": OWNER_APX,
  "at_risk>expired": OWNER_APX,
  "paused>expired": OWNER_APX,
  "expired>active": OWNER,
  "achieved>active": OWNER,
};

const who = (actors: readonly GoalActor[]) =>
  actors.length === 1 ? "the owner" : actors.includes("agent") ? "anyone" : "the owner or APX itself";

/** What the owner agreed: changed after `draft` only by the owner. */
const agreed = (g: GoalDraft | ProjectGoal) =>
  JSON.stringify([
    g.class,
    g.statement,
    g.why ?? null,
    g.criteria.map((c) => [c.id, c.text, c.source, c.check ?? null]),
    (g.phases ?? []).map((p) => [p.name, p.until]),
    g.ends_at ?? null,
    g.review_every ?? null,
    g.limits,
  ]);
/** What APX keeps up in a running goal: not an agent's. */
const kept = (g: GoalDraft | ProjectGoal) =>
  JSON.stringify([g.routines ?? null, (g.phases ?? []).map((p) => p.routines ?? null), g.reviewed_at ?? null]);

function moveProblem(from: GoalStatus | "none", next: GoalDraft, actor: GoalActor, at: Date): string | undefined {
  const to = next.status;
  if (to === "achieved" && next.class === "maintenance")
    return `a maintenance goal is never achieved: the owner reviews it, renews it, pauses it or abandons it ${WHY}`;
  if (from === to) return undefined;
  const ends = next.ends_at ? Date.parse(next.ends_at) : undefined;
  if (to === "abandoned") return actor === "owner" ? undefined : `only the owner abandons a goal ${WHY}`;
  const actors = MOVES[`${from}>${to}`];
  if (!actors) return `a goal does not go from ${from} to ${to}`;
  if (to === "achieved" && actor === "agent")
    return `an agent never marks a goal achieved: only the owner or a fact APX checks does ${WHY}`;
  if (!actors.includes(actor)) return `only ${who(actors)} moves a goal from ${from} to ${to} ${WHY}`;
  if (to === "achieved" && actor === "apx" && next.criteria.some((c) => c.status !== "met"))
    return `APX marks a goal achieved only once every criterion is met ${WHY}`;
  if (to === "expired" && (ends === undefined || ends > at.getTime()))
    return "a goal expires only once its end has passed";
  if (from === "expired" && (ends === undefined || ends <= at.getTime()))
    return "a goal extended past its end needs a new end in the future";
  return undefined;
}

function criterionProblem(prev: GoalCriterion["status"], c: GoalDraft["criteria"][number], actor: GoalActor) {
  if (c.status === prev) return undefined;
  if (c.status === "met" && actor === "agent")
    return `an agent never marks a criterion met: only the owner or a fact APX checks does ${WHY}`;
  if (c.status === "met" && c.source === "owner_action" && actor !== "owner")
    return `"${c.text}" is the owner's to confirm ${WHY}`;
  if (prev === "met" && actor === "agent") return `an agent does not reopen a met criterion ${WHY}`;
  return undefined;
}

/**
 * The goal after `actor` sends `next` (undefined removes it), stamped at `at`, or why it is refused. `before` is the
 * stored goal; a new draft replaces one that is finished (achieved, abandoned, expired).
 */
export function goalChange(
  before: ProjectGoal | undefined,
  sent: GoalDraft | undefined,
  actor: GoalActor,
  at: Date,
): GoalChange {
  if (!sent)
    return !before || actor === "owner" ? { goal: undefined } : { refused: `only the owner removes a goal ${WHY}` };
  const next = unstamped(sent);
  const replaces = !!before && next.status === "draft" && FINISHED.includes(before.status);
  const prev = replaces ? undefined : before;
  const refused =
    moveProblem(prev?.status ?? "none", next, actor, at) ??
    (prev && prev.status !== "draft" && actor !== "owner" && agreed(prev) !== agreed(next)
      ? `only the owner changes a goal once it is agreed ${WHY}`
      : undefined) ??
    (prev && prev.status !== "draft" && actor === "agent" && kept(prev) !== kept(next)
      ? `a goal's routines and reviews are kept by APX ${WHY}`
      : undefined) ??
    next.criteria
      .map((c) => criterionProblem(prev?.criteria.find((p) => p.id === c.id)?.status ?? "pending", c, actor))
      .find(Boolean);
  if (refused) return { refused };
  return { goal: stamped(prev, next, actor, at) };
}

/** The goal without what APX stamps, which a caller may send back from a read and never sets. */
function unstamped(g: GoalDraft): GoalDraft {
  const { status_since: _s, status_by: _b, created_at: _c, updated_at: _u, ...rest } = g;
  return { ...rest, criteria: g.criteria.map(({ met_at: _a, met_by: _m, ...c }) => c) };
}

/** What APX stamps: when it was made and changed, who last moved its status, when and by whom each criterion was met. */
function stamped(prev: ProjectGoal | undefined, next: GoalDraft, actor: GoalActor, at: Date): ProjectGoal {
  const now = at.toISOString();
  const moved = !prev || prev.status !== next.status;
  const criteria = next.criteria.map((c): GoalCriterion => {
    const was = prev?.criteria.find((p) => p.id === c.id);
    if (c.status !== "met") return c;
    if (was?.status === "met" && was.met_at && was.met_by) return { ...c, met_at: was.met_at, met_by: was.met_by };
    return { ...c, met_at: now, met_by: actor === "owner" ? "owner" : "apx" };
  });
  return {
    ...next,
    criteria,
    created_at: prev?.created_at ?? now,
    updated_at: now,
    status_since: moved ? now : prev.status_since,
    status_by: moved ? actor : prev.status_by,
  };
}
