import { Suspense, lazy, useDeferredValue, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Slider } from "../ui/controls";
import { useSavedPlan } from "../editor/useSavedPlan";
import { useProject } from "../hooks/useProjectStore";
import { PHASES, planSchedule, showDate, toDay } from "./build";
import { useRecord } from "./useRecord";
import { NoPlan } from "./BuildScreen";
import "./project.css";

const HouseScene = lazy(() => import("../house/HouseScene"));

/** Timeline of the build with the home shown at the chosen phase. The builder keeps it up to date. */
export function Schedule({ stories, saved, onChange, canEdit }) {
  const plan = planSchedule(saved), current = Math.min(plan.done, PHASES.length - 1), [at, setAt] = useState(current);
  useEffect(() => setAt(current), [current]);
  const model = useDeferredValue(useMemo(() => ({ stories }), [stories])), phase = plan.phases[at], span = plan.end - plan.start, now = Date.now(), today = (now - plan.start) / span;
  const set = (change) => onChange({ start: toDay(plan.start), weeks: {}, done: 0, ...(saved || {}), ...change });
  return (
    <div className="schedule">
      <div className="schedule-top">
        <div className="schedule-view">
          <Suspense fallback={null}><HouseScene plan={model} stage={phase.stage} detail={false} label={`The home during ${phase.label.toLowerCase()}`} /></Suspense>
          <div className="build-scrub"><Slider label={phase.label} value={at} min={0} max={PHASES.length - 1} step={1} format={(v) => `${showDate(plan.phases[v].from)} to ${showDate(plan.phases[v].to)}`} onChange={setAt} /></div>
        </div>
        <dl className="facts">
          <div><dt>Start</dt><dd><input type="date" aria-label="Start date" value={toDay(plan.start)} onChange={(e) => e.target.value && set({ start: e.target.value })} /></dd></div>
          <div><dt>Finish</dt><dd>{showDate(plan.end, true)}</dd></div>
          <div><dt>Length</dt><dd>{plan.total} weeks</dd></div>
          <div><dt>Progress</dt><dd>{plan.percent}%<span className="bar"><i style={{ transform: `scaleX(${plan.percent / 100})` }} /></span></dd></div>
          {canEdit && <div className="facts-actions"><button type="button" className="primary" disabled={plan.done >= PHASES.length} onClick={() => set({ done: plan.done + 1 })}>{plan.done < PHASES.length ? "Finish this phase" : "All phases done"}</button>{plan.done > 0 && <button type="button" className="quiet" onClick={() => set({ done: plan.done - 1 })}>Undo</button>}</div>}
        </dl>
      </div>
      <ol className="gantt" aria-label="Phases">
        {plan.phases.map((p, i) => (
          <li key={p.id} data-state={p.state} data-on={i === at || undefined}>
            <button type="button" onClick={() => setAt(i)}>
              <span className="gantt-name">{p.label}</span>
              <span className="gantt-track">{today > 0 && today < 1 && <em style={{ left: `${today * 100}%` }} />}<i style={{ left: `${((p.from - plan.start) / span) * 100}%`, width: `${((p.to - p.from) / span) * 100}%` }} /></span>
            </button>
            <span className="gantt-weeks">{canEdit && p.state !== "done" ? <><button type="button" aria-label={`Shorten ${p.label}`} disabled={p.weeks <= 1} onClick={() => set({ weeks: { ...(saved?.weeks || {}), [p.id]: p.weeks - 1 } })}>−</button><b>{p.weeks} wk</b><button type="button" aria-label={`Lengthen ${p.label}`} onClick={() => set({ weeks: { ...(saved?.weeks || {}), [p.id]: p.weeks + 1 } })}>+</button></> : <b>{p.state === "done" ? "Done" : `${p.weeks} wk`}</b>}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

export default function ScheduleScreen() {
  const { stories } = useSavedPlan(), { projectId } = useProject(), [record, update] = useRecord(projectId), navigate = useNavigate();
  if (!stories) return <NoPlan />;
  if (record === undefined) return null;
  return (
    <div className="page is-wide">
      <Schedule stories={stories} saved={record?.schedule} onChange={(schedule) => update({ schedule })} canEdit={false} />
      <p className="note page-foot">Phase lengths are typical starting points, not a promise. Your builder adjusts them once they accept the job. <button type="button" className="text-link" onClick={() => navigate("/browse")}>Find a builder</button></p>
    </div>
  );
}
