/**
 * Projects, builder requests and chats, kept in this browser.
 * Same shapes the FastAPI routers return, so screens do not know the difference.
 * Residential and Builder share one store, which is what lets one person demo both sides.
 */
import { CLIENT_PROJECTS, DEMO_PROJECT, SAMPLE_REVIEWS } from "../data/demoProject";

const KEY = "vision:local:v4";
export const DEMO_PROJECT_ID = "d0d0d0d0d0d0d0d0d0d0d0d0";
const listeners = new Set();

const now = () => new Date().toISOString();
const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, "0")).join("");
const newest = (field) => (a, b) => String(b[field] || "").localeCompare(String(a[field] || ""));
const clone = (value) => JSON.parse(JSON.stringify(value));

function seed() {
  const created = now(), stamp = { created_at: created, updated_at: created };
  // Two sample clients, so the Builder side has a request to answer and a job under way.
  const clients = CLIENT_PROJECTS.map((p) => ({ ...p.project, id: newId(), owner: "client", ...stamp }));
  const requests = clients.map((c, i) => ({ id: newId(), project_id: c.id, project_name: c.name, builder_id: "1", builder_name: "Quillstone Homes", address: c.location.address, budget: c.generate_params.budget.max, status: CLIENT_PROJECTS[i].status, created_at: created }));
  const job = clients.findIndex((_, i) => CLIENT_PROJECTS[i].status === "approved"), conv = { id: newId(), project_id: clients[job].id, project_name: clients[job].name, builder_id: "1", builder_name: "Quillstone Homes", owner: "client", created_at: created, last_message_at: created };
  return {
    projects: [{
      id: DEMO_PROJECT_ID, name: DEMO_PROJECT.projectName, floor_plan: DEMO_PROJECT.floorPlan, story_plans: DEMO_PROJECT.storyPlans,
      generate_params: DEMO_PROJECT.generateParams, location: { address: "San Antonio, TX" }, schedule: null, ...stamp,
    }, ...clients],
    requests, conversations: [conv], reviews: SAMPLE_REVIEWS,
    messages: CLIENT_PROJECTS[job].messages.map(([sender_role, text]) => ({ id: newId(), conversation_id: conv.id, sender_id: sender_role, sender_role, text, created_at: created })),
  };
}

let data;
function load() {
  if (data) return data;
  try { data = JSON.parse(localStorage.getItem(KEY)); } catch { data = null; }
  if (!data?.projects) { data = seed(); save(); }
  return data;
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(data)); }
  catch { throw new Error("This browser is out of storage. Delete a project and try again."); }
  listeners.forEach((fn) => fn());
}
/** Another tab may be the other side of the demo, so pick up its changes. */
if (typeof window !== "undefined") {
  window.addEventListener("storage", (e) => {
    if (e.key === KEY) { data = null; listeners.forEach((fn) => fn()); }
  });
}
export function subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); }

const find = (list, id, name) => {
  const item = load()[list].find((x) => x.id === id);
  if (!item) throw new Error(`${name} not found`);
  return item;
};

/** Read at once, for the first screen: one project, or the newest of your own. */
export const peekProject = (id) => { const own = load().projects.filter((p) => p.owner !== "client").sort(newest("updated_at")), p = id ? load().projects.find((q) => q.id === id) : own[0]; return p ? clone(p) : null; };

export const projectsApi = {
  list: async () => clone(load().projects.filter((p) => p.owner !== "client").sort(newest("updated_at"))),
  available: async () => clone(load().projects),
  create: async (body) => {
    const project = { materials: [], notes: "", ...clone(body), id: newId(), created_at: now(), updated_at: now() };
    load().projects.push(project); save();
    return clone(project);
  },
  get: async (id) => clone(find("projects", id, "Project")),
  getPublic: async (id) => clone(find("projects", id, "Project")),
  update: async (id, body) => {
    const project = find("projects", id, "Project");
    Object.entries(clone(body)).forEach(([k, v]) => { if (v !== null) project[k] = v; });
    project.updated_at = now(); save();
    return clone(project);
  },
  updateSchedule: (id, schedule) => projectsApi.update(id, { schedule }),
  delete: async (id) => {
    find("projects", id, "Project");
    data.projects = data.projects.filter((p) => p.id !== id);
    data.requests = data.requests.filter((r) => r.project_id !== id);
    data.conversations = data.conversations.filter((c) => c.project_id !== id);
    save();
    return { deleted: true };
  },
  finish: async (id) => {
    const done = await projectsApi.update(id, { status: "completed", completed_at: now() });
    const conv = data.conversations.find((c) => c.project_id === id);
    if (conv) await chatApi.sendMessage(conv.id, "This project is complete. Thank you for building with us.", "builder");
    return done;
  },
  completedCount: async () => ({ count: load().projects.filter((p) => p.status === "completed").length }),
};

export const builderRequestsApi = {
  create: async (body) => {
    const same = load().requests.find((r) => r.project_id === body.project_id && r.builder_id === String(body.builder_id) && r.status === "pending");
    if (same) return clone(same);
    const request = { ...body, builder_id: String(body.builder_id), id: newId(), status: "pending", created_at: now() };
    data.requests.push(request); save();
    return clone(request);
  },
  list: async () => clone([...load().requests].sort(newest("created_at"))),
  allPending: async () => clone(load().requests.filter((r) => r.status === "pending").sort(newest("created_at"))),
  allApproved: async () => clone(load().requests.filter((r) => r.status === "approved").sort(newest("created_at"))),
  updateStatus: async (id, status) => {
    const request = find("requests", id, "Request");
    request.status = status;
    if (status === "approved" && !data.conversations.some((c) => c.project_id === request.project_id)) {
      const conv = {
        id: newId(), project_id: request.project_id, project_name: request.project_name,
        builder_id: request.builder_id, builder_name: request.builder_name, created_at: now(), last_message_at: now(),
      };
      data.conversations.push(conv);
      const place = request.address ? ` at ${request.address}` : "";
      await chatApi.sendMessage(conv.id, `Hi, this is ${request.builder_name}. We accepted your request for ${request.project_name}${place}. What would you like to talk through first?`, "builder");
    }
    save();
    return clone(request);
  },
};

export const reviewsApi = {
  list: async () => clone(load().reviews),
  reply: async (id, reply) => { find("reviews", id, "Review").reply = reply || null; save(); },
};

const side = (role) => (role || localStorage.getItem("vision_user_type")) === "builder" ? "builder" : "homeowner";

export const chatApi = {
  role: (role) => role || side(role),
  listConversations: async (role) => clone(load().conversations
    .filter((c) => (side(role) === "builder" || c.owner !== "client") && !c[`${side(role)}_archived_at`] && !c[`${side(role)}_deleted_at`]).sort(newest("last_message_at"))),
  listArchived: async (role) => clone(load().conversations
    .filter((c) => (side(role) === "builder" || c.owner !== "client") && c[`${side(role)}_archived_at`] && !c[`${side(role)}_deleted_at`]).sort(newest("last_message_at"))),
  getMessages: async (id) => clone(load().messages.filter((m) => m.conversation_id === id)),
  sendMessage: async (id, text, senderRole) => {
    const conv = find("conversations", id, "Conversation");
    const message = { id: newId(), conversation_id: id, sender_id: senderRole, sender_role: senderRole, text: text.trim(), created_at: now() };
    data.messages.push(message);
    conv.last_message_at = message.created_at; save();
    return clone(message);
  },
  archiveConversation: async (id, role) => { find("conversations", id, "Conversation")[`${side(role)}_archived_at`] = now(); save(); return { ok: true }; },
  unarchiveConversation: async (id, role) => { find("conversations", id, "Conversation")[`${side(role)}_archived_at`] = null; save(); return { ok: true }; },
  deleteConversation: async (id, role) => { find("conversations", id, "Conversation")[`${side(role)}_deleted_at`] = now(); save(); return { ok: true }; },
};
