import { useLocation, useNavigate } from "react-router-dom";
import { useProject } from "../hooks/useProjectStore";

/** Shown wherever a screen needs a floor plan. Finishing the open project brings you back to the screen you wanted. */
export default function NoPlan() {
  const go = useNavigate(), { pathname } = useLocation(), { projectId, projectName } = useProject();
  return projectId ? (
    <div className="empty"><h2>{projectName} has no floor plan yet</h2><p>Make one from a budget. You will come right back here.</p><button type="button" className="primary" onClick={() => go("/plan", { state: { finish: projectId, back: pathname } })}>Make the floor plan</button></div>
  ) : (
    <div className="empty"><h2>No project open</h2><p>Start from a budget, or open a project you already have.</p><div className="empty-actions"><button type="button" className="primary" onClick={() => go("/plan")}>New plan</button><button type="button" className="outline" onClick={() => go("/dashboard")}>See projects</button></div></div>
  );
}
