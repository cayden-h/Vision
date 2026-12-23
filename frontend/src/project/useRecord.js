/** Live views of the local store. They refresh when anything changes, including in another tab. */
import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { projectsApi } from "../services/api";
import { subscribe } from "../services/localStore";
import { useProject } from "../hooks/useProjectStore";
import { drawnFloors, openPlan } from "../editor/planOps";

export function useLive(read, deps = []) {
  const [value, setValue] = useState(undefined), fn = useRef(read); fn.current = read;
  useEffect(() => { let on = true; const go = () => fn.current().then((v) => on && setValue(v), () => on && setValue(null)); go(); const stop = subscribe(go); return () => { on = false; stop(); }; }, deps); // eslint-disable-line react-hooks/exhaustive-deps
  return value;
}
/** One saved project and a way to change it. Undefined while loading, null when missing. */
export function useRecord(id) {
  const record = useLive(() => (id ? projectsApi.get(id) : Promise.resolve(null)), [id]);
  return [record, useCallback((change) => (id ? projectsApi.update(id, change) : Promise.resolve()), [id])];
}
/** Makes a project the open one, then goes to a screen. */
export function useOpenProject() {
  const store = useProject(), navigate = useNavigate();
  return (p, to = "/develop", state) => {
    if (p.id !== store.projectId) { store.resetProject(); store.setProjectName(p.name); store.setProjectId(p.id); store.setGenerateParams(p.generate_params || null); const floors = drawnFloors(p.story_plans, p.floor_plan); if (floors) store.setStoryPlans(floors); }
    if (to) navigate(to, { state });
  };
}
/** A saved project’s floors, completed the same way as in the editor, so every screen and both sides draw the same home. */
export const storiesOf = (p) => { const floors = drawnFloors(p?.story_plans, p?.floor_plan); return floors && openPlan(floors); };
