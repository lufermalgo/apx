// The overview's goal card (DECISIONS.md#d-308): what the project is for and how it goes, read-only, so the owner does
// not have to ask. Nothing shows while the project has no goal.
import "../styles/goal-card.css";
import type { ProjectGoal } from "@apx/protocol";
import { Badge, Icons } from "@apx/ui";
import { dueLabel, shortWhen } from "../common/format.ts";
import { useT } from "../i18n/index.ts";
import { goalView } from "./goalView.ts";
import { OverviewCard } from "./OverviewCards.tsx";

const MARK = { met: Icons.CircleCheck, blocked: Icons.TriangleAlert, pending: Icons.Circle } as const;

export function ProjectGoalCard({ goal }: { goal: ProjectGoal }) {
  const t = useT();
  const now = new Date();
  const v = goalView(goal, now);
  return (
    <OverviewCard title={t("goal.title")}>
      <div className="goalcard__head">
        <Badge tone={v.tone} dot>
          {t(`goal.status.${v.status}`)}
        </Badge>
        <span className="goalcard__class">{t(`goal.class.${goal.class}`)}</span>
      </div>
      <p className="goalcard__statement">{goal.statement}</p>
      {goal.why && <p className="projside__hint">{goal.why}</p>}
      {goal.status_note && <p className="goalcard__note">{goal.status_note}</p>}
      {(v.phase || v.next) && (
        <p className="projside__hint">
          {v.phase && t("goal.phase", { name: v.phase.name, until: dueLabel(v.phase.until, now).text })}
          {v.phase && v.next && " · "}
          {v.next && t(v.next.kind === "ends" ? "goal.ends" : "goal.review", { at: dueLabel(v.next.at, now).text })}
        </p>
      )}
      <h3 className="goalcard__sub">{t("goal.criteria", { met: v.met, total: v.criteria.length })}</h3>
      <ul className="goalcard__criteria">
        {v.criteria.map((c) => {
          const Mark = MARK[c.state];
          return (
            <li key={c.id} className={`goalcard__criterion is-${c.state}`}>
              <Mark size={14} aria-label={t(`goal.criterion.${c.state}`)} />
              <span className="goalcard__ctext">
                {c.text}
                {c.state === "met" && c.met_at ? (
                  <span className="goalcard__cwhen"> · {shortWhen(c.met_at, now)}</span>
                ) : c.owner && c.state !== "met" ? (
                  <span className="goalcard__cwhen"> · {t("goal.yours")}</span>
                ) : null}
              </span>
            </li>
          );
        })}
      </ul>
      {goal.limits.length > 0 && (
        <>
          <h3 className="goalcard__sub">{t("goal.limits")}</h3>
          <ul className="goalcard__limits">
            {goal.limits.map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ul>
        </>
      )}
    </OverviewCard>
  );
}
