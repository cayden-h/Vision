import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { dollars, number } from "../ui/controls";
import { PlanThumb } from "../planner/PlanDrawing";
import { projectsApi } from "../services/api";
import { useProject } from "../hooks/useProjectStore";
import { livingArea } from "../editor/planOps";
import { priceBuild } from "../project/build";
import { storiesOf, useLive, useOpenProject } from "../project/useRecord";
import "../project/project.css";
import "./people.css";

export function Card({ project, children, onOpen, tag }) {
  const stories = storiesOf(project), price = stories && priceBuild(stories, project.generate_params || {});
  return (
    <article className="card">
      <button type="button" className="card-open" onClick={onOpen} aria-label={`Open ${project.name}`}>
        <span className="card-plan">{stories ? <PlanThumb plan={stories[0]} furniture /> : <span className="note">No floor plan yet</span>}</span>
        {tag && <span className="tag">{tag}</span>}
      </button>
      <div className="card-body"><h2>{project.name}</h2>{stories && <p className="note">{number(livingArea(stories))} sq ft, {dollars(price.range.low)} to {dollars(price.range.high)}</p>}{children}</div>
    </article>
  );
}

/** Rename, copy and delete. Deleting asks once more in place, because it cannot be undone. */
function Manage({ project }) {
  const store = useProject(), [mode, setMode] = useState(null), close = () => setMode(null);
  const rename = (e) => { e.preventDefault(); const name = new FormData(e.currentTarget).get("name").trim(); if (name) { projectsApi.update(project.id, { name }); if (store.projectId === project.id) store.setProjectName(name); } close(); };
  const copy = () => { const { id, created_at, updated_at, plot, schedule, ...rest } = project; projectsApi.create({ ...rest, name: `${project.name} copy` }); close(); }; // eslint-disable-line no-unused-vars
  const drop = () => { if (store.projectId === project.id) store.resetProject(); projectsApi.delete(project.id); };
  if (mode === "rename") return <form className="card-form" onSubmit={rename}><input className="text-input" name="name" aria-label="Project name" defaultValue={project.name} maxLength={48} autoFocus onKeyDown={(e) => e.key === "Escape" && close()} /><button type="submit" className="primary">Save</button></form>;
  if (mode === "delete") return <div className="card-form"><span>Delete this project for good?</span><button type="button" className="quiet" onClick={close}>Keep</button><button type="button" className="quiet is-danger" onClick={drop}>Delete</button></div>;
  return <div className="card-actions"><button type="button" onClick={() => setMode("rename")}>Rename</button><button type="button" onClick={copy}>Copy</button><button type="button" onClick={() => setMode("delete")}>Delete</button></div>;
}

/** Home and Projects are one screen: everything you have started, and a way to start more. */
export default function Home() {
  const projects = useLive(() => projectsApi.list()), open = useOpenProject(), navigate = useNavigate();
  if (!projects) return null;
  return (
    <div className="page">
      <header className="page-head"><h1>Your projects</h1><button type="button" className="primary" onClick={() => navigate("/plan")}>New plan</button></header>
      {projects.length === 0 ? <div className="empty is-inline"><h2>Nothing here yet</h2><p>Set a budget and Vision draws a first plan for you.</p></div>
        : <div className="cards">{projects.map((p) => <Card key={p.id} project={p} onOpen={() => open(p, "/preview3d")}><div className="card-go">{!storiesOf(p) ? <button type="button" onClick={() => open(p, "/plan", { finish: p.id, back: "/develop" })}>Make the floor plan</button> : <><button type="button" onClick={() => open(p, "/develop")}>Edit plan</button><button type="button" onClick={() => open(p, "/schedule")}>Schedule</button><button type="button" onClick={() => open(p, "/feasibility")}>Land</button></>}</div><Manage project={p} /></Card>)}</div>}
    </div>
  );
}
