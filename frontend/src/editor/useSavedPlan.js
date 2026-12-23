/** The open project’s plan, saved to the project a moment after every change. */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useProject } from "../hooks/useProjectStore";
import { projectsApi } from "../services/api";
import { openPlan } from "./planOps";

export function useSavedPlan() {
  const { floorPlan, storyPlans, setStoryPlans, generateParams, setGenerateParams, projectId } = useProject();
  const source = storyPlans.length ? storyPlans : floorPlan?.rooms?.length ? [floorPlan] : null;
  // Older plans are completed once when opened, then kept as they are.
  const stories = useMemo(() => (source ? openPlan(source) : null), [source?.[0], source?.length, storyPlans]); // eslint-disable-line react-hooks/exhaustive-deps
  const [saved, setSaved] = useState(true), timer = useRef(null), pending = useRef(null);

  const flush = useCallback(() => {
    clearTimeout(timer.current);
    const body = pending.current; pending.current = null;
    if (!body || !body.id) { setSaved(true); return; }
    projectsApi.update(body.id, body.data).then(() => setSaved(true), () => setSaved(false));
  }, []);
  const queue = useCallback((data) => { pending.current = { id: projectId, data: { ...(pending.current?.data || {}), ...data } }; setSaved(false); clearTimeout(timer.current); timer.current = setTimeout(flush, 500); }, [projectId, flush]);
  useEffect(() => flush, [flush]);

  const save = useCallback((next) => { setStoryPlans(next); queue({ floor_plan: next[0], story_plans: next }); }, [setStoryPlans, queue]);
  const saveParams = useCallback((change) => { const next = { ...generateParams, ...change }; setGenerateParams(next); queue({ generate_params: next }); }, [generateParams, setGenerateParams, queue]);
  return { stories, save, saved, params: generateParams || {}, saveParams };
}
