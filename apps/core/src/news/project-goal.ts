import type { NewsEntry } from "./entries.ts";

// Told once to an owner with a project: a project can now keep a draft of its goal, shown on its overview. Agreeing it
// on a card comes with the kickoff, so this entry offers no button.
export const PROJECT_GOAL_NEWS: NewsEntry = {
  id: "project-goal",
  since: "2.20.0",
  title: {
    en: "A goal for each project",
    es: "Un objetivo para cada proyecto",
  },
  about: {
    en:
      "Your super-agent can write down a project's goal with you: what it is for, how you will know it is done and " +
      "what is never done without you. The project's overview shows it. Only you, or a fact APX checks, mark it " +
      "achieved.",
    es:
      "Tu superagente puede anotar con vos el objetivo de un proyecto: para qué es, cómo vas a saber que está listo " +
      "y qué nunca se hace sin vos. El resumen del proyecto lo muestra. Solo vos, o un hecho que APX comprueba, lo " +
      "marcan como logrado.",
  },
  applies: (facts) => (facts.projects ?? 0) > 0,
  text:
    "A project can keep a goal (apx_settings projects.goal_set, read with projects.goal_get): class achievement " +
    "(with ends_at) or maintenance (review_every days), the statement and why in the owner's words, 2 to 5 criteria " +
    "each checked by APX (apx_check) or confirmed by the owner (owner_action), phases and limits. You write it only " +
    "as a draft, with the owner's words; it shows on the project's overview. You never agree it, mark a criterion " +
    "met or the goal achieved. Mention it when the owner starts something that has an end or a rule to keep.",
  actions: [],
};
