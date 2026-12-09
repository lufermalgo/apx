import { z } from "zod";
import { schemaFields } from "./schema-fields.ts";

export const Id = z.string().min(1).max(128);

/** What a project is, as the owner picks it in its settings. A project's file may still name another kind. */
export const ProjectKind = z.enum(["personal", "app", "company", "software", "other"]);

/**
 * An agent's permission mode, in the order the owner picks from (DECISIONS.md#d-106). `manual`: every call that changes
 * something waits for the owner. `auto` (the default): reads anywhere but APX's home, writes and runs commands in the
 * folder it works in and its temp folder, and asks only for strong actions. `accept_edits`: as auto, but a command that
 * changes something asks. `plan`: reads and proposes, changes nothing. `total`: nothing waits (DECISIONS.md#d-047).
 */
export const Autonomy = z.enum(["manual", "auto", "accept_edits", "plan", "total"]);
export type Autonomy = z.infer<typeof Autonomy>;
/** The mode of an agent and a project that set none. */
export const DEFAULT_AUTONOMY: Autonomy = "auto";

/**
 * What a tool call does, by risk: reads; changes the project (files, memory, delegating); acts outside in the owner's
 * name (messages, posts, clicks on the web); or cannot be undone (deleting, granting). DECISIONS.md#d-090
 */
export const ToolRisk = z.enum(["read", "write", "outside", "irreversible"]);
export type ToolRisk = z.infer<typeof ToolRisk>;
/** An agent's own rule for one risk: runs without asking, asks first, or is never used. */
export const RulePolicy = z.enum(["auto", "ask", "off"]);
export type RulePolicy = z.infer<typeof RulePolicy>;
/** Its rules by risk; a risk left out follows its autonomy. */
export const AgentRules = z.object(
  schemaFields({
    read: () => RulePolicy.optional(),
    write: () => RulePolicy.optional(),
    outside: () => RulePolicy.optional(),
    irreversible: () => RulePolicy.optional(),
  }),
);
export type AgentRules = z.infer<typeof AgentRules>;

/**
 * What each autonomy amounts to per risk, only as the editor shows it: the core runs the mode itself, so this is never
 * saved as an agent's rules (DECISIONS.md#d-090).
 */
export const AUTONOMY_RULES: Record<Autonomy, Required<AgentRules>> = {
  manual: { read: "auto", write: "ask", outside: "ask", irreversible: "ask" },
  auto: { read: "auto", write: "auto", outside: "ask", irreversible: "ask" },
  accept_edits: { read: "auto", write: "auto", outside: "ask", irreversible: "ask" },
  plan: { read: "auto", write: "off", outside: "off", irreversible: "off" },
  total: { read: "auto", write: "auto", outside: "auto", irreversible: "auto" },
};

/**
 * How a subproject names the base project as its parent (the base has no id of its own elsewhere: it is the absence of
 * a project). Never a real project's id, which always starts with `p_`.
 */
export const BASE_PROJECT_ID = "~default";

/** The base project (no folder): the owner may name it, describe it and give it a kind, like any other. */
export const BaseProject = z.object(
  schemaFields({
    name: () => z.string().trim().min(1).max(80),
    description: () => z.string().max(500).optional(),
    kind: () => ProjectKind.optional(),
    /** How far its agents go on their own when they set nothing themselves. Absent = auto. */
    autonomy: () => Autonomy.optional(),
  }),
);
export type BaseProject = z.infer<typeof BaseProject>;

const OrgSlug = z
  .string()
  .regex(/^[a-z0-9][a-z0-9-]*$/)
  .max(40);
/** An area of a company project ("Finance"): agents and roles belong to one. */
export const OrgArea = z.object(
  schemaFields({
    slug: () => OrgSlug,
    name: () => z.string().trim().min(1).max(60),
    goal: () => z.string().max(300).optional(),
  }),
);
/** A role the company has ("Chief Financial Officer"), in an area or general. An agent takes one. */
export const OrgRole = z.object(
  schemaFields({
    slug: () => OrgSlug,
    name: () => z.string().trim().min(1).max(80),
    area: () => OrgSlug.optional(),
    description: () => z.string().max(500).optional(),
  }),
);
/** A project's areas and roles: `.apx/organization.json` (v1's format), the base project's in APX's settings. */
export const Organization = z.object(
  schemaFields({
    areas: () => z.array(OrgArea).max(40),
    roles: () => z.array(OrgRole).max(200),
  }),
);
export type Organization = z.infer<typeof Organization>;
export type ProjectKind = z.infer<typeof ProjectKind>;

/**
 * A safety limit, not a budget: a project's AGENTS.md (and .apx/memory.md) reach its agents whole up to this many
 * UTF-16 code units. Past it, the head and tail are sent with a marker naming the lines left out.
 * The owner-facing CLI/UI notice covers AGENTS.md only; token usage depends on the content and model.
 */
export const AGENTS_MD_LIMIT = 200_000;

/**
 * A project's goal, kept by APX and never in its folder (DECISIONS.md#d-308): what the project is for, how APX knows it
 * is met, and how it goes. An achievement ends by a date; a maintenance goal is a rule kept for good and reviewed with
 * the owner every `review_every` days. Only the owner or a fact APX checks itself marks a criterion met or the goal
 * achieved (apps/core/src/domain/goals.ts): never an agent.
 */
export const GoalClass = z.enum(["achievement", "maintenance"]);
export type GoalClass = z.infer<typeof GoalClass>;
/** A goal is "blocked" by its criteria (`blocked`) and reads `at_risk` with a note; there is no blocked status. */
export const GoalStatus = z.enum([
  "draft",
  "agreed",
  "active",
  "at_risk",
  "achieved",
  "expired",
  "paused",
  "abandoned",
]);
export type GoalStatus = z.infer<typeof GoalStatus>;
/** Who changes a goal: the owner, APX itself (a fact it checked, a date), or an agent through its tools. */
export const GoalActor = z.enum(["owner", "apx", "agent"]);
export type GoalActor = z.infer<typeof GoalActor>;
const GoalTime = z.iso.datetime({ offset: true });

/**
 * A fact APX checks by itself for an `apx_check` criterion. `command`: a test or check command run in the project's
 * folder; `date`: met once `at` has passed. More kinds may be added; "an agent closed a task" is never one.
 */
export const GoalCheck = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("command"), command: z.string().trim().min(1).max(300) }).strict(),
  z.object({ kind: z.literal("date"), at: GoalTime }).strict(),
]);
export type GoalCheck = z.infer<typeof GoalCheck>;

const criterionFields = {
  id: z
    .string()
    .regex(/^[a-z0-9][a-z0-9-]*$/)
    .max(40),
  /** In the owner's words: "no appointment left unconfirmed 24 h before". */
  text: z.string().trim().min(1).max(300),
  /** `apx_check`: APX checks a fact; `owner_action`: something the owner does, which APX asks them about. */
  source: z.enum(["apx_check", "owner_action"]),
  check: GoalCheck.optional(),
  status: z.enum(["pending", "met", "blocked"]).default("pending"),
  /** What showed it, a link or a note. */
  evidence: z.string().max(2000).optional(),
};
const criterionStamps = {
  /** When and by whom it was met: set by APX, never sent. */
  met_at: z.string().optional(),
  met_by: z.enum(["owner", "apx"]).optional(),
};
export const GoalCriterion = z.object({ ...criterionFields, ...criterionStamps }).strict();
export type GoalCriterion = z.infer<typeof GoalCriterion>;

/** A stretch of the goal ("close watch") until a date; its routines are turned off when it ends. */
export const GoalPhase = z
  .object({
    name: z.string().trim().min(1).max(80),
    until: GoalTime,
    routines: z.array(Id).max(20).optional(),
  })
  .strict();
export type GoalPhase = z.infer<typeof GoalPhase>;

const goalFields = {
  class: GoalClass,
  statement: z.string().trim().min(1).max(500),
  why: z.string().trim().max(1000).optional(),
  phases: z.array(GoalPhase).max(6).optional(),
  /** Required for an achievement. */
  ends_at: GoalTime.optional(),
  /** Days between reviews with the owner; required for a maintenance goal. */
  review_every: z.number().int().min(1).max(366).optional(),
  /** When the owner last reviewed a maintenance goal. */
  reviewed_at: z.string().optional(),
  /** What is never done without the owner. */
  limits: z.array(z.string().trim().min(1).max(300)).max(10).default([]),
  /** The goal's routines, all phases: turned off when it ends. */
  routines: z.array(Id).max(40).optional(),
  status: GoalStatus,
  /** Why it is so, in plain words (at risk, paused, expired). */
  status_note: z.string().max(500).optional(),
};
const goalStamps = {
  status_since: z.string(),
  status_by: GoalActor,
  created_at: z.string(),
  updated_at: z.string(),
};

/** Its class's date, phases in order and inside it, criteria with distinct ids and a check only where APX checks. */
type Shaped = {
  class: GoalClass;
  ends_at?: string | undefined;
  review_every?: number | undefined;
  phases?: { until: string }[] | undefined;
  criteria: { id: string; source: string; check?: unknown }[];
};
function goalShape(g: Shaped, ctx: z.RefinementCtx) {
  const bad = (message: string, path: (string | number)[]) => ctx.addIssue({ code: "custom", message, path });
  if (g.class === "achievement" && !g.ends_at) bad("an achievement needs ends_at", ["ends_at"]);
  if (g.class === "maintenance" && !g.review_every) bad("a maintenance goal needs review_every", ["review_every"]);
  const ids = new Set<string>();
  g.criteria.forEach((c, i) => {
    if (ids.has(c.id)) bad(`criterion id ${c.id} is repeated`, ["criteria", i, "id"]);
    ids.add(c.id);
    if (c.check && c.source !== "apx_check") bad("only an apx_check criterion has a check", ["criteria", i, "check"]);
  });
  const end = g.ends_at ? Date.parse(g.ends_at) : Infinity;
  let last = -Infinity;
  (g.phases ?? []).forEach((p, i) => {
    const until = Date.parse(p.until);
    if (until <= last) bad("phases go in order of their end", ["phases", i, "until"]);
    if (until > end) bad("a phase ends after the goal", ["phases", i, "until"]);
    last = until;
  });
}

export const ProjectGoal = z
  .object({ ...goalFields, ...goalStamps, criteria: z.array(GoalCriterion).min(2).max(5) })
  .strict()
  .superRefine(goalShape);
export type ProjectGoal = z.infer<typeof ProjectGoal>;
/**
 * What a caller sends: the goal as projects.goal_get gave it, changed. What APX stamps may come back with it and is
 * ignored: APX sets it again (apps/core/src/domain/goals.ts).
 */
export const ProjectGoalInput = z
  .object({
    ...goalFields,
    ...z.object(goalStamps).partial().shape,
    criteria: z
      .array(z.object({ ...criterionFields, ...criterionStamps }).strict())
      .min(2)
      .max(5),
  })
  .strict()
  .superRefine(goalShape);
export type ProjectGoalInput = z.input<typeof ProjectGoalInput>;

export const Project = z.object(
  schemaFields({
    /** False only in the optional history catalog after the owner unregisters a folder. */
    registered: () => z.boolean().optional(),
    id: () => Id,
    name: () => z.string(),
    description: () => z.string().optional(),
    /** "company", "software", "personal"… as the project's .apx/project.json says. */
    kind: () => z.string().optional(),
    /** false when the registered folder is not on disk (moved, unmounted drive). */
    present: () => z.boolean().default(true),
    /**
     * Why a folder that is there could not be read: `waiting`, the system has not let APX in yet (a macOS privacy
     * prompt nobody answered); `denied`, it refused. Known only to the running core.
     */
    unreadable: () => z.enum(["waiting", "denied"]).optional(),
    /**
     * `.apc/`, the folder earlier versions used, still holds its agents or settings because the core could not move them
     * to `.apx/` (projects.move_folder retries). While `.apx/` does not exist the project works from `.apc/`. Known
     * only to the running core.
     */
    legacy_folder: () => z.literal(true).optional(),
    /** Blob name from the design system catalog, used as the project's avatar. */
    blob: () => z.string().optional(),
    path: () => z.string().optional(),
    /** How far its agents go on their own when they set nothing themselves; kept by APX, never in the folder. */
    autonomy: () => Autonomy.optional(),
    /** Absolute folders its agents may read and never change (another checkout, docs); kept by APX. */
    read_only_folders: () => z.array(z.string()).optional(),
    /** AGENTS.md's length when it is past AGENTS_MD_LIMIT: its agents get the head and tail, not all of it. */
    agents_md_chars: () => z.number().int().optional(),
    /**
     * Set on a subproject: the project it belongs to, or BASE_PROJECT_ID for the base project. One level only (a
     * subproject has none of its own). Its parent's agents work in it, and it takes its parent's variables, skills, MCP
     * servers and apps under its own; its memory is its own. Kept by APX, never in the folder.
     */
    parent: () => Id.optional(),
    /** What it is for and how it goes; kept by APX, changed only through projects.goal_set. */
    goal: () => ProjectGoal.optional(),
  }),
);
export type Project = z.infer<typeof Project>;
