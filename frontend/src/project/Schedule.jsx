import { Suspense, lazy, useDeferredValue, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { dollars } from "../ui/controls";
import { useSavedPlan } from "../editor/useSavedPlan";
import { useProject } from "../hooks/useProjectStore";
import { PHASES, addDays, phaseCosts, planSchedule, priceBuild, rainDays, showDate, toDay } from "./build";
import { PARTS, RAIN } from "./costs";
import { useRecord } from "./useRecord";
import NoPlan from "./NoPlan";
import "./project.css";

const HouseScene = lazy(() => import("../house/HouseScene")), DAY = 86400000;
const near = (v) => dollars(Math.round(v / 500) * 500), days = (n) => (n === 1 ? "1 rain day" : `${n} rain days`);

/** Every month the build touches, clipped to the build, with its rain and what is spent in it. */
function monthsOf(plan, costs) {
  const out = [];
  for (let d = new Date(plan.start.getFullYear(), plan.start.getMonth(), 1); d < plan.end; d = new Date(d.getFullYear(), d.getMonth() + 1, 1)) {
    const next = new Date(d.getFullYear(), d.getMonth() + 1, 1), from = Math.max(d, plan.start), to = Math.min(next, plan.end);
    out.push({ key: +d, label: d.toLocaleDateString("en-US", { month: "short" }), year: d.getMonth() === 0 || !out.length ? d.getFullYear() : null, from, to, rain: RAIN[d.getMonth()], cost: costs && plan.phases.reduce((n, p) => n + costs[p.id] * Math.max(0, Math.min(to, p.to) - Math.max(from, p.from)) / (p.to - p.from), 0) });
  }
  return out;
}

/** The build on a calendar, with the home shown at the chosen phase. The builder keeps it up to date. */
export function Schedule({ stories, params, saved, onChange, canEdit }) {
  const plan = planSchedule(saved), current = Math.min(plan.done, PHASES.length - 1), [at, setAt] = useState(current), [playing, setPlaying] = useState(false);
  useEffect(() => setAt(current), [current]);
  useEffect(() => { if (!playing) return undefined; if (at >= PHASES.length - 1) { setPlaying(false); return undefined; } const t = setTimeout(() => setAt(at + 1), 1300); return () => clearTimeout(t); }, [playing, at]);
  const model = useDeferredValue(useMemo(() => ({ stories }), [stories])), costs = useMemo(() => phaseCosts(priceBuild(stories, params || {})), [stories, params]), months = monthsOf(plan, costs), top = Math.max(1, ...months.map((m) => m.cost || 0));
  const phase = plan.phases[at], span = plan.end - plan.start, place = (d) => `${((d - plan.start) / span) * 100}%`, now = new Date(), today = now > plan.start && now < plan.end;
  const set = (change) => onChange({ start: toDay(plan.start), weeks: {}, done: 0, ...(saved || {}), ...change }), stretch = (n) => set({ weeks: { ...(saved?.weeks || {}), [phase.id]: phase.weeks + n } }), pick = (i) => { setPlaying(false); setAt(i); };
  const paid = costs && plan.phases.slice(0, at + 1).reduce((n, p) => n + costs[p.id], 0), wet = rainDays(phase.from, phase.to);
  const choices = plan.phases.filter((p) => p.decide && p.state === "next").map((p) => ({ ...p, by: addDays(p.from, -7 * p.decide[1]) })).sort((a, b) => a.by - b.by).slice(0, 4);
  return (
    <div className="schedule">
      <dl className="sched-head">
        <div><dt>Start</dt><dd><input type="date" aria-label="Start date" value={toDay(plan.start)} onChange={(e) => e.target.value && set({ start: e.target.value })} /></dd></div>
        <div><dt>Finish</dt><dd>{showDate(plan.end, true)}</dd></div>
        <div><dt>Length</dt><dd>{plan.total} weeks</dd></div>
        <div><dt>Progress</dt><dd>{plan.percent}%<span className="bar"><i style={{ transform: `scaleX(${plan.percent / 100})` }} /></span></dd></div>
      </dl>

      <div className="sched-top">
        <div className="schedule-view">
          <Suspense fallback={null}><HouseScene plan={model} stage={phase.stage} detail={false} zoom={false} label={`The home during ${phase.label.toLowerCase()}`} /></Suspense>
          <button type="button" className="sched-play" onClick={() => { if (!playing && at >= PHASES.length - 1) setAt(0); setPlaying(!playing); }}>{playing ? "Pause" : "Play the build"}</button>
        </div>
        <section className="sched-phase" style={{ "--hue": PARTS[phase.part].hue }} aria-live={playing ? "off" : "polite"}>
          <header><span>{at + 1} of {PHASES.length}</span><div><button type="button" aria-label="Previous phase" disabled={at === 0} onClick={() => pick(at - 1)}><svg viewBox="0 0 24 24"><path d="m14 6-6 6 6 6" /></svg></button><button type="button" aria-label="Next phase" disabled={at === PHASES.length - 1} onClick={() => pick(at + 1)}><svg viewBox="0 0 24 24"><path d="m10 6 6 6-6 6" /></svg></button></div></header>
          <h2>{phase.label}</h2>
          <p>{phase.about}</p>
          <dl className="cost-lines">
            <div><dt>Dates</dt><dd>{showDate(phase.from)} to {showDate(phase.to)}</dd></div>
            <div><dt>Length</dt><dd className="sched-weeks">{canEdit && phase.state !== "done" && <button type="button" aria-label={`Shorten ${phase.label}`} disabled={phase.weeks <= 1} onClick={() => stretch(-1)}>−</button>}{phase.weeks === 1 ? "1 week" : `${phase.weeks} weeks`}{canEdit && phase.state !== "done" && <button type="button" aria-label={`Lengthen ${phase.label}`} onClick={() => stretch(1)}>+</button>}</dd></div>
            {phase.wet && <div><dt>Weather</dt><dd>About {days(wet)}</dd></div>}
            {costs && <div><dt>Cost</dt><dd>{near(costs[phase.id])}</dd></div>}
            {costs && <div><dt>Spent by the end</dt><dd>{near(paid)}</dd></div>}
          </dl>
          {canEdit && <div className="sched-actions"><button type="button" className="primary" disabled={plan.done >= PHASES.length} onClick={() => set({ done: plan.done + 1 })}>{plan.done < PHASES.length ? `Finish ${plan.phases[plan.done].label.toLowerCase()}` : "All phases done"}</button>{plan.done > 0 && <button type="button" className="quiet" onClick={() => set({ done: plan.done - 1 })}>Undo</button>}</div>}
        </section>
      </div>

      <section className="cal" aria-label="Calendar">
        <div className="cal-legend">{Object.entries(PARTS).map(([id, p]) => <span key={id} style={{ "--hue": p.hue }}><i />{p.label}</span>)}</div>
        <div className="cal-scroll"><div className="cal-grid">
          <div className="cal-months" aria-hidden="true">{months.map((m) => <span key={m.key} style={{ left: place(m.from), width: `${((m.to - m.from) / span) * 100}%` }}>{m.to - m.from > 9 * DAY && <>{m.label}{m.year && <small> {m.year}</small>}</>}</span>)}</div>
          <ol>
            {today && <li className="cal-today" aria-hidden="true" style={{ left: place(now) }}><span>Today</span></li>}
            {plan.phases.map((p, i) => { const left = (p.from - plan.start) / span; return (
              <li key={p.id} data-state={p.state} data-on={i === at || undefined} style={{ "--hue": PARTS[p.part].hue }}>
                <button type="button" aria-pressed={i === at} aria-label={`${p.label}, ${showDate(p.from)} to ${showDate(p.to)}${p.state === "done" ? ", done" : ""}`} onClick={() => pick(i)}>
                  <i style={{ left: place(p.from), width: `${((p.to - p.from) / span) * 100}%` }}>{p.state === "done" && <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>}</i>
                  <span style={left > 0.6 ? { right: `calc(${100 - left * 100}% + 10px)` } : { left: `calc(${place(p.to)} + 10px)` }}>{p.label}</span>
                </button>
              </li>); })}
          </ol>
          <div className="cal-row"><h3>Rain days</h3><div>{months.map((m) => <span key={m.key} title={`About ${m.rain} days with rain in a full month`} style={{ left: place(m.from), width: `${((m.to - m.from) / span) * 100}%` }}><b style={{ "--wet": (m.rain - 4) / 7 }}>{m.to - m.from > 9 * DAY ? Math.round(m.rain) : ""}</b></span>)}</div></div>
          {costs && <div className="cal-row is-cost"><h3>Spent each month</h3><div>{months.map((m) => <span key={m.key} style={{ left: place(m.from), width: `${((m.to - m.from) / span) * 100}%` }}><em>{m.to - m.from > 9 * DAY ? `$${Math.round(m.cost / 1000)}k` : ""}</em><b style={{ transform: `scaleY(${m.cost / top})` }} /></span>)}</div></div>}
        </div></div>
      </section>

      {choices.length > 0 && <section className="decide"><h2>{canEdit ? "Choices to get from your client" : "Choices to make next"}</h2><ul>{choices.map((c) => <li key={c.id} style={{ "--hue": PARTS[c.part].hue }}><time dateTime={toDay(c.by)}><b>{c.by.getDate()}</b>{c.by.toLocaleDateString("en-US", { month: "short" })}</time><div><strong>{c.decide[0]}</strong><span>{c.by < now ? "Due now" : `Before ${c.label.toLowerCase()}`}</span></div></li>)}</ul></section>}
    </div>
  );
}

export default function ScheduleScreen() {
  const { stories, params } = useSavedPlan(), { projectId } = useProject(), [record, update] = useRecord(projectId), navigate = useNavigate();
  if (!stories) return <NoPlan />;
  if (record === undefined) return null;
  return (
    <div className="page is-wide">
      <Schedule stories={stories} params={params} saved={record?.schedule} onChange={(schedule) => update({ schedule })} canEdit={false} />
      <p className="note page-foot">Phase lengths and choice dates are typical starting points, not a promise. Costs split the middle of your estimate. Rain is the San Antonio average for 2016 to 2025 (Open-Meteo). Your builder updates the dates once they accept the job. <button type="button" className="text-link" onClick={() => navigate("/browse")}>Find a builder</button></p>
    </div>
  );
}
