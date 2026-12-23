import { Suspense, lazy, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { dollars, number } from "../ui/controls";
import { judgeBudget, judgeWideRange } from "../planner/costEstimate";
import PlanDrawing from "../planner/PlanDrawing";
import { checks } from "../editor/planOps";
import { useSavedPlan } from "../editor/useSavedPlan";
import { useProject } from "../hooks/useProjectStore";
import { CLADDING, ROOFING, finishesFor } from "../house/finishes";
import { planSchedule, priceBuild, showDate } from "./build";
import { useRecord } from "./useRecord";
import { NoPlan } from "./BuildScreen";
import "./project.css";

const HouseScene = lazy(() => import("../house/HouseScene"));

/** One page to share with family, a lender or a builder. Prints cleanly. */
export default function SummaryScreen() {
  const { stories, params } = useSavedPlan(), { projectId, projectName } = useProject(), [record] = useRecord(projectId), navigate = useNavigate(), model = useMemo(() => ({ stories }), [stories]), scene = useRef(null), [photo, setPhoto] = useState(null);
  if (!stories) return <NoPlan />;
  const price = priceBuild(stories, params), plan = planSchedule(record?.schedule), rooms = stories.flatMap((s) => s.rooms), count = (t) => rooms.filter((r) => r.type === t).length, look = finishesFor(stories[0]), budget = params.budget?.max || 0;
  const verdict = price.commercial ? judgeWideRange(budget, price.range) : judgeBudget(budget, price.range), problems = checks(stories), biggest = price.layers && [...price.layers].sort((a, b) => b.cost - a.cost).slice(0, 5), most = biggest?.[0].cost;
  return (
    <div className="page summary">
      <header className="page-head"><div><h1>{projectName}</h1><p className="note">{record?.location?.address || "No address yet"}</p></div><div className="page-actions"><button type="button" className="outline" onClick={() => setPhoto(scene.current.image())}>Print or save PDF</button><button type="button" className="primary" onClick={() => navigate("/browse")}>Send to a builder</button></div></header>
      <div className="summary-hero"><Suspense fallback={null}><HouseScene ref={scene} plan={model} interactive={false} /></Suspense>{/* Browsers print live 3D as a blank box, so print a picture of it. */}{photo && <img src={photo} alt="" onLoad={() => { window.print(); setPhoto(null); }} />}</div>
      <div className="summary-cost"><p className="verdict" data-tone={verdict.tone}>{budget ? verdict.label : "Early estimate"}</p><h2>{dollars(price.range.low)} <span>to</span> {dollars(price.range.high)}</h2><p className="note">Building only, without land. {budget > 0 && `Your budget is ${dollars(budget)}.`}</p></div>
      <dl className="facts is-row">
        <div><dt>Size</dt><dd>{number(price.sqft)} sq ft</dd></div>
        {!price.commercial && <><div><dt>Bedrooms</dt><dd>{count("bedroom")}</dd></div><div><dt>Bathrooms</dt><dd>{count("bathroom")}</dd></div></>}
        <div><dt>Floors</dt><dd>{stories.length}</dd></div>
        <div><dt>Outside</dt><dd>{CLADDING[look.cladding]?.label}, {(ROOFING[look.roofing] || "").toLowerCase()} roof</dd></div>
        <div><dt>Build time</dt><dd>{plan.total} weeks, to {showDate(plan.end, true)}</dd></div>
      </dl>
      <div className="summary-plans">{stories.map((s, i) => <figure key={s.id}><figcaption>{stories.length > 1 ? `Floor ${i + 1}` : "Floor plan"}</figcaption><PlanDrawing story={s} title={`Floor ${i + 1}`} /></figure>)}</div>
      {biggest && <section className="summary-layers"><h3>Where the money goes</h3>{biggest.map((l) => <div key={l.id}><span>{l.label}</span><span className="bar"><i style={{ transform: `scaleX(${l.cost / most})` }} /></span><b>{dollars(Math.round(l.cost / 1000) * 1000)}</b></div>)}</section>}
      {problems.length > 0 && <section><h3>To check</h3><ul>{problems.map((p, i) => <li key={i}>{p.text}</li>)}</ul></section>}
      <p className="note">An early estimate from public data, not a bid. Layout checks are not a building code review. Ask a licensed builder before you commit.</p>
    </div>
  );
}
