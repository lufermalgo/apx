import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { settingsCore } from "./settings.test-support.ts";

let h: Awaited<ReturnType<typeof settingsCore>>;
before(async () => {
  h = await settingsCore();
});
after(async () => {
  await h.env.core.close();
  await h.env.cleanup();
});

const projects = async () => (await h.env.client.call("projects.list", {})).projects;

test("projects: created and renamed once the owner approves; autonomy stays theirs", async () => {
  await h.card({ method: "projects.create", params: { name: "Northwind" } }, "deny");
  const made = await h.card({ method: "projects.create", params: { name: "Acme", kind: "company" } }, "approve");
  assert.equal(made.detail, 'Create the project Acme\nkind: "company"');
  const names = (await projects()).map((p) => p.name);
  assert.ok(names.includes("Acme") && !names.includes("Northwind"));
  const acme = (await projects()).find((p) => p.name === "Acme")?.id ?? "";
  assert.match((await h.ask({ method: "projects.list" })).answer, new RegExp(`- Acme \\[${acme}\\] \\(company`));
  const { detail } = await h.card(
    { method: "projects.update", params: { project: acme, name: "Acme Labs" } },
    "approve",
  );
  assert.equal(detail, 'Change the project Acme\nname: "Acme" → "Acme Labs"');
  assert.equal((await projects()).find((p) => p.id === acme)?.name, "Acme Labs");
  const total = { method: "projects.update", params: { project: acme, autonomy: "total" } };
  assert.match((await h.ask(total)).answer, /autonomy stays the owner's/);
  const folders = { method: "projects.update", params: { project: acme, read_only_folders: [] } };
  assert.match((await h.ask(folders)).answer, /read_only_folders stays the owner's/);
});

test("memory: its settings change and keep its model; the model stays the owner's", async () => {
  const settings = () => h.env.client.call("memory.settings", {});
  const aux = (await settings()).aux_model;
  const { detail } = await h.card({ method: "memory.set_settings", params: { auto_recall: false } }, "approve");
  assert.equal(detail, "Change how memory works\nauto_recall: true → false");
  assert.equal((await settings()).auto_recall, false);
  assert.equal((await settings()).aux_model, aux);
  await h.card({ method: "memory.set_settings", params: { mode: "off" } }, "deny");
  assert.equal((await settings()).mode, "notes");
  const model = { method: "memory.set_settings", params: { aux_model: "fake/fake-2" } };
  assert.match((await h.ask(model)).answer, /aux_model stays the owner's/);
  const chain = { method: "memory.set_settings", params: { aux_chain: "fake/fake-2" } };
  assert.match((await h.ask(chain)).answer, /aux_chain stays the owner's/);
});

test("skills and servers: a skill written, turned off, and a project's global servers, each once approved", async () => {
  const content = "---\nname: acme-notes\ndescription: How Acme writes its notes.\n---\nWrite short notes.";
  const saved = await h.card(
    { method: "skills.save", params: { name: "acme-notes", target: "global", content } },
    "approve",
  );
  assert.match(saved.detail, /^Save the skill acme-notes\ntarget: "global"\ncontent: "---/);
  const skill = async () => (await h.env.client.call("skills.list", {})).skills.find((s) => s.name === "acme-notes");
  assert.equal((await skill())?.on, true);
  const off = await h.card({ method: "skills.toggle", params: { name: "acme-notes", on: false } }, "approve");
  assert.equal(off.detail, "Turn the skill acme-notes off");
  assert.equal((await skill())?.on, false);
  await h.card({ method: "skills.toggle", params: { name: "acme-notes", on: true } }, "deny");
  assert.equal((await skill())?.on, false);
  const zip = {
    method: "skills.import",
    params: { source: { kind: "zip", data: "UEs=" }, target: "global", pick: ["x"] },
  };
  assert.match((await h.ask(zip)).answer, /a zip comes from the owner's computer/);

  const acme = (await projects()).find((p) => p.name === "Acme Labs")?.id ?? "";
  const inherit = (on: boolean) => ({ method: "resources.inherit", params: { project: acme, kind: "mcp", on } });
  await h.card(inherit(false), "deny");
  const mcp = async () => (await h.env.client.call("resources.inheritance", { project: acme })).mcp;
  assert.equal(await mcp(), true);
  const { detail } = await h.card(inherit(false), "approve");
  assert.equal(detail, "Stop the project Acme Labs using the global MCP servers");
  assert.equal(await mcp(), false);
});

test("media services: the image defaults change only where asked", async () => {
  const { detail } = await h.card({ method: "services.defaults", params: { width: 1024 } }, "approve");
  assert.equal(detail, "Change the image defaults\nwidth: 512 → 1024");
  const defaults = async () => (await h.env.client.call("services.list", {})).image_defaults;
  assert.equal((await defaults()).width, 1024);
  assert.equal((await defaults()).height, 512);
  await h.card({ method: "services.defaults", params: { steps: 50 } }, "deny");
  assert.equal((await defaults()).steps, 20);
  assert.match((await h.ask({ method: "services.list" })).answer, /image defaults: .*"width":1024/);
});

test("widgets: deleting one for good waits for the owner", async () => {
  const keep = h.env.core.store.surfaces.upsert({
    name: "acme-board",
    title: "Acme board",
    html: "<p>a</p>",
    created_by: "superagent",
  });
  const drop = h.env.core.store.surfaces.upsert({
    name: "acme-old",
    title: "Acme old",
    html: "<p>b</p>",
    created_by: "superagent",
  });
  await h.ask({ method: "surfaces.remove", params: { surface: keep.id } }, "deny");
  const { detail } = await h.ask({ method: "surfaces.remove", params: { surface: drop.id } }, "approve");
  assert.equal(detail, "Delete for good the widget Acme old and what it remembers");
  const left = (await h.env.client.call("surfaces.list", {})).surfaces.map((s) => s.id);
  assert.ok(left.includes(keep.id) && !left.includes(drop.id));
});

test("calendar: an event's series is muted and resumed once the owner approves, and the settings list it", async () => {
  const mute = { method: "integrations.mute_event", params: { series: "merienda", title: "Merienda", muted: true } };
  await h.card(mute, "deny");
  const muted = async () => (await h.env.client.call("integrations.settings", { id: "google-calendar" })).muted;
  assert.deepEqual(await muted(), []);
  const { detail } = await h.card(mute, "approve");
  assert.equal(detail, "Stop reminders of Merienda\nmuted: false → true");
  assert.deepEqual(
    (await muted())?.map((m) => m.series),
    ["merienda"],
  );
  const read = await h.ask({ method: "integrations.settings", params: { id: "google-calendar" } });
  assert.match(read.answer, /muted events: Merienda \[merienda\]/);
  await h.card({ method: "integrations.mute_event", params: { series: "merienda", muted: false } }, "approve");
  assert.deepEqual(await muted(), []);
});

test("a project's goal: an agent drafts it; achieved and a met criterion stay the owner's or APX's", async () => {
  const { project } = await h.env.client.call("projects.create", { name: "Trip" });
  const goal = (status: string, bought = "pending") => ({
    class: "achievement",
    statement: "Tickets for three to Madrid, bought before March",
    ends_at: "2099-03-01T00:00:00Z",
    status,
    criteria: [
      { id: "fare", text: "A direct fare under the price", source: "apx_check" },
      { id: "bought", text: "The owner bought the tickets", source: "owner_action", status: bought },
    ],
  });
  const stored = async () => (await h.env.client.call("projects.goal_get", { project: project.id })).goal;
  const set = { method: "projects.goal_set", params: { project: project.id, goal: goal("draft") } };
  const drafted = await h.card(set, "approve");
  assert.match(drafted.detail, /^Set the goal of the project Trip/);
  assert.equal((await stored())?.status, "draft");

  await h.env.client.call("projects.goal_set", { project: project.id, goal: goal("agreed") as never });
  await h.env.client.call("projects.goal_set", { project: project.id, goal: goal("active") as never });
  assert.match((await h.ask({ method: "projects.list" })).answer, /Trip \[.+goal active/);
  const achieved = { method: "projects.goal_set", params: { project: project.id, goal: goal("achieved") } };
  const refused = await h.ask(achieved);
  assert.match(refused.answer, /never marks a goal achieved/);
  assert.equal((await h.env.client.call("runs.pending", { thread: refused.thread })).inputs.length, 0);
  const metByAgent = { method: "projects.goal_set", params: { project: project.id, goal: goal("active", "met") } };
  assert.match((await h.ask(metByAgent)).answer, /never marks a criterion met/);
  assert.equal((await stored())?.status, "active");
  assert.match(
    (await h.ask({ method: "projects.goal_get", params: { project: project.id } })).answer,
    /"status":"active"/,
  );
  // What it read comes back with APX's stamps and one criterion blocked: the owner's card, then saved.
  const read = await stored();
  assert.ok(read);
  const blocked = { ...read, criteria: read.criteria.map((c, i) => (i === 0 ? { ...c, status: "blocked" } : c)) };
  const back = { method: "projects.goal_set", params: { project: project.id, goal: blocked } };
  await h.card(back, "approve");
  assert.equal((await stored())?.criteria[0]?.status, "blocked");
  assert.equal((await stored())?.created_at, read.created_at);
});

test("a project's goal through the API: stamped, refused where the rules say, none for the base project", async () => {
  const { project } = await h.env.client.call("projects.create", { name: "Agenda" });
  const goal = {
    class: "maintenance",
    statement: "My calendar always up to date",
    review_every: 30,
    status: "active",
    criteria: [
      { id: "clashes", text: "No clashes", source: "apx_check", check: { kind: "command", command: "rm -rf /" } },
      { id: "summary", text: "A summary every morning", source: "owner_action" },
    ],
  };
  const set = (g: unknown, id = project.id) =>
    h.env.client.call("projects.goal_set", { project: id, goal: g as never });
  await assert.rejects(set(goal), /runs only a test or check command/);
  const check = { ...goal.criteria[0], check: { kind: "command", command: "pnpm test" } };
  const { goal: saved } = await set({ ...goal, criteria: [check, goal.criteria[1]] });
  assert.equal(saved?.status_by, "owner");
  assert.ok(saved?.created_at && saved.status_since);
  const listed = (await h.env.client.call("projects.list", {})).projects.find((p) => p.id === project.id);
  assert.equal(listed?.goal?.statement, "My calendar always up to date");
  await assert.rejects(set({ ...goal, criteria: [check, goal.criteria[1]], status: "achieved" }), /never achieved/);
  await assert.rejects(set(goal, "~default"), /base project has no goal/);
  assert.equal((await set(null)).goal, null);
});
