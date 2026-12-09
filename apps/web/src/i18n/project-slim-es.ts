import type { MessageKey } from "./en.ts";

// La columna lateral de un proyecto (sus subproyectos y agentes), sus pestañas vacías, la galería de artefactos y la
// lista de memoria.
export const esProjectSlim: Partial<Record<MessageKey, string>> = {
  "projside.label": "Subproyectos y agentes",
  "projside.openSub": "Abrir {name}",
  "projside.own": "Propio",
  "projside.everywhere": "Todos",
  "project.emptyTab": "Todavía no hay nada acá en {name}.",
  "artifacts.openItem": "Abrir {title} al lado de la lista",
  "artifacts.byYou": "Vos",
  "memory.kindLabel": "Recuerdo",
  "goal.title": "Objetivo",
  "goal.class.achievement": "Logro",
  "goal.class.maintenance": "Mantenimiento",
  "goal.status.draft": "Borrador",
  "goal.status.agreed": "Acordado",
  "goal.status.active": "En curso",
  "goal.status.at_risk": "En riesgo",
  "goal.status.achieved": "Logrado",
  "goal.status.expired": "Vencido",
  "goal.status.paused": "Pausado",
  "goal.status.abandoned": "Abandonado",
  "goal.phase": "Ahora: {name}, hasta {until}",
  "goal.ends": "Termina {at}",
  "goal.review": "Próxima revisión con vos {at}",
  "goal.criteria": "Se logra cuando ({met} de {total})",
  "goal.criterion.met": "Cumplido",
  "goal.criterion.blocked": "Bloqueado",
  "goal.criterion.pending": "Pendiente",
  "goal.yours": "lo confirmás vos",
  "goal.limits": "Nunca sin vos",
};
