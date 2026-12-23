import { useNavigate, useParams } from "react-router-dom";
import { useMemo, useState } from "react";
import { Segmented, dollars, number } from "../ui/controls";
import { judgeBudget, judgeWideRange } from "../planner/costEstimate";
import HouseViewer from "../house/HouseViewer";
import { builderRequestsApi, projectsApi } from "../services/api";
import { checks } from "../editor/planOps";
import { saveDxf } from "../editor/saveDxf";
import { PHASES, choiceFor, LAYERS, planSchedule, priceBuild } from "../project/build";
import { Schedule } from "../project/Schedule";
import { storiesOf, useLive, useRecord } from "../project/useRecord";
import PlanSet from "../plans/PlanSet";
import { Card } from "./Home";
import "../project/project.css";
import "./people.css";

const withProjects = async (requests) => (await Promise.all(requests.map(async (request) => { try { return { request, project: await projectsApi.get(request.project_id) }; } catch { return null; } }))).filter(Boolean);

/** Accepted work, with where each job stands. */
export function Jobs() {
  const jobs = useLive(async () => withProjects(await builderRequestsApi.allApproved())), pending = useLive(() => builderRequestsApi.allPending()), navigate = useNavigate(), [tab, setTab] = useState("active");
  if (!jobs || !pending) return null;
  const done = jobs.filter((j) => j.project.status === "completed"), active = jobs.filter((j) => j.project.status !== "completed"), shown = tab === "done" ? done : active;
  return (
    <div className="page">
      <header className="page-head"><h1>Jobs</h1><Segmented hideLabel label="Show" value={tab} onChange={setTab} options={[{ value: "active", label: `Active (${active.length})` }, { value: "done", label: `Completed (${done.length})` }]} /></header>
      {pending.length > 0 && <button type="button" className="notice" onClick={() => navigate("/builderrequests")}><span>{pending.length === 1 ? `New request: ${pending[0].project_name}` : `${pending.length} new requests`}</span><b>Review</b></button>}
      {shown.length === 0 ? <div className="empty is-inline"><h2>{tab === "done" ? "No completed jobs yet" : "No active jobs"}</h2><p>{tab === "done" ? "Finished jobs move here." : "Accept a request to start one."}</p></div>
        : <div className="cards">{shown.map(({ project }) => { const s = planSchedule(project.schedule), now = s.phases[Math.min(s.done, PHASES.length - 1)]; return <Card key={project.id} project={project} onOpen={() => navigate(`/client-project/${project.id}`)}><p className="job-now"><span>{project.status === "completed" ? "Complete" : now.label}</span><b>{project.status === "completed" ? 100 : s.percent}%</b></p><span className="bar"><i style={{ transform: `scaleX(${project.status === "completed" ? 1 : s.percent / 100})` }} /></span></Card>; })}</div>}
    </div>
  );
}

const when = (iso) => new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
/** Tells the builder how fresh the plan is. It follows the client’s saves. */
const Fresh = ({ project }) => (project.plan_saved_at ? <> · Client changed the plan {when(project.plan_saved_at)}</> : null);

function Facts({ project, stories, price }) {
  const rooms = stories.flatMap((s) => s.rooms), count = (t) => rooms.filter((r) => r.type === t).length, budget = project.generate_params?.budget?.max || 0, verdict = price.commercial ? judgeWideRange(budget, price.range) : judgeBudget(budget, price.range), lot = project.generate_params?.lot;
  return (
    <dl className="facts is-row">
      <div><dt>Client budget</dt><dd>{budget ? dollars(budget) : "Not set"}</dd></div>
      <div><dt>Our estimate</dt><dd>{dollars(price.range.low)} to {dollars(price.range.high)}{budget > 0 && <small className="verdict" data-tone={verdict.tone}>{verdict.label}</small>}</dd></div>
      <div><dt>Size</dt><dd>{number(price.sqft)} sq ft, {stories.length === 1 ? "1 floor" : `${stories.length} floors`}</dd></div>
      {!price.commercial && <div><dt>Rooms</dt><dd>{count("bedroom")} bed, {count("bathroom")} bath</dd></div>}
      {lot && <div><dt>Lot</dt><dd>{lot.width} × {lot.depth} ft</dd></div>}
      <div><dt>Address</dt><dd>{project.location?.address || "Not set"}</dd></div>
    </dl>
  );
}

/** New work. Look at the home before saying yes. */
export function Requests() {
  const list = useLive(async () => withProjects(await builderRequestsApi.allPending())), navigate = useNavigate(), [at, setAt] = useState(0), [note, setNote] = useState(null);
  const chosen = list?.[Math.min(at, list.length - 1)], stories = useMemo(() => storiesOf(chosen?.project), [chosen]);
  if (!list) return null;
  if (!list.length) return <div className="empty"><h2>{note || "No new requests"}</h2><p>Plans that clients send you show up here.</p><button type="button" className="primary" onClick={() => navigate("/builderdashboard")}>See jobs</button></div>;
  const { request, project } = chosen;
  if (!stories) return <div className="empty"><h2>{project.name} has no floor plan yet</h2><p>You can answer once the client has drawn one.</p></div>;
  const answer = async (status) => { await builderRequestsApi.updateStatus(request.id, status); setAt(0); if (status === "approved") navigate(`/client-project/${project.id}`); else setNote("Request declined"); };
  return (
    <div className="page">
      <header className="page-head"><div>{list.length > 1 ? <Segmented hideLabel label="Request" value={Math.min(at, list.length - 1)} onChange={setAt} options={list.map((l, i) => ({ value: i, label: l.project.name }))} /> : <h1>{project.name}</h1>}<p className="note">Sent to {request.builder_name}<Fresh project={project} /></p></div><div className="page-actions"><button type="button" className="outline" onClick={() => answer("denied")}>Decline</button><button type="button" className="primary" onClick={() => answer("approved")}>Accept job</button></div></header>
      <div className="job-view" key={project.id}><HouseViewer stories={stories} /></div>
      <Facts project={project} stories={stories} price={priceBuild(stories, project.generate_params || {})} />
      <PlanSet project={project} stories={stories} problems={checks(stories)} />
    </div>
  );
}

/** One accepted job: the home, its plan, materials and schedule. */
export function Job() {
  const { id } = useParams(), [project, update] = useRecord(id), navigate = useNavigate(), [tab, setTab] = useState("home"), [sure, setSure] = useState(false);
  const stories = useMemo(() => storiesOf(project), [project]);
  if (project === undefined) return null;
  if (!stories) return <div className="empty"><h2>This job is gone</h2><p>The client may have deleted it.</p><button type="button" className="primary" onClick={() => navigate("/builderdashboard")}>See jobs</button></div>;
  const price = priceBuild(stories, project.generate_params || {}), problems = checks(stories), complete = project.status === "completed";
  return (
    <div className="page is-wide job">
      <header className="page-head"><div><h1>{project.name}</h1><p className="note">{complete ? "Complete" : project.location?.address || "No address yet"}<Fresh project={project} /></p></div>
        <div className="page-actions">{sure ? <><button type="button" className="quiet" onClick={() => setSure(false)}>Not yet</button><button type="button" className="primary" onClick={() => { projectsApi.finish(id); setSure(false); }}>Yes, it is complete</button></> : <><button type="button" className="outline" onClick={() => navigate("/builderchat", { state: { project: id } })}>Message client</button>{!complete && <button type="button" className="primary" onClick={() => setSure(true)}>Mark complete</button>}</>}</div></header>
      <div className="job-tabs"><Segmented hideLabel label="View" value={tab} onChange={setTab} options={[{ value: "home", label: "3D home" }, { value: "plan", label: "Floor plan" }, { value: "materials", label: "Materials" }, { value: "schedule", label: "Schedule" }]} />{tab === "plan" && <button type="button" className="quiet" onClick={() => saveDxf(stories, project.name)}>Export DXF</button>}</div>
      {tab === "home" && <><div className="job-view"><HouseViewer stories={stories} /></div><Facts project={project} stories={stories} price={price} /></>}
      {tab === "plan" && <PlanSet project={project} stories={stories} problems={problems} />}
      {tab === "materials" && <table className="materials"><thead><tr><th>Layer</th><th>Client’s choice</th>{price.layers && <th>Estimate</th>}</tr></thead><tbody>{LAYERS.map((l, i) => <tr key={l.id}><td>{l.label}</td><td>{choiceFor(l, stories, project.generate_params)?.[1] || "Builder’s standard"}</td>{price.layers && <td>{dollars(Math.round(price.layers[i].cost / 500) * 500)}</td>}</tr>)}</tbody></table>}
      {tab === "schedule" && <Schedule stories={stories} params={project.generate_params} saved={project.schedule} onChange={(schedule) => update({ schedule })} canEdit={!complete} />}
    </div>
  );
}
