import { useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { BUILDERS, SPECIALTIES } from "../data/builders";
import { builderRequestsApi, projectsApi } from "../services/api";
import { useProject } from "../hooks/useProjectStore";
import { storiesOf, useLive } from "../project/useRecord";
import "../project/project.css";
import "./people.css";

const SORTS = { near: ["Nearest", (a, b) => parseFloat(a.distance) - parseFloat(b.distance)], rated: ["Highest rated", (a, b) => b.rating - a.rating], done: ["Most built", (a, b) => b.projectsCompleted - a.projectsCompleted] };
export const Avatar = ({ text }) => <span className="avatar" aria-hidden="true">{text}</span>;
export const Stars = ({ value }) => <span className="stars" role="img" aria-label={`${value} out of 5`}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 2.7 5.8 6.3.8-4.6 4.3 1.2 6.3L12 17.1l-5.6 3.1 1.2-6.3L3 9.6l6.3-.8z" /></svg>{value.toFixed(1)}</span>;

function Ask({ builder, onClose }) {
  const { projectId } = useProject(), projects = useLive(() => projectsApi.list()), requests = useLive(() => builderRequestsApi.list()), [pick, setPick] = useState(projectId), [sent, setSent] = useState(false), navigate = useNavigate();
  if (!projects || !requests) return null;
  const ready = projects.filter(storiesOf), chosen = ready.find((p) => p.id === pick) || ready[0], already = (p) => requests.find((r) => r.project_id === p?.id && r.builder_id === String(builder.id) && r.status !== "denied");
  const send = async () => { await builderRequestsApi.create({ project_id: chosen.id, project_name: chosen.name, builder_id: builder.id, builder_name: builder.name, address: chosen.location?.address || "", budget: chosen.generate_params?.budget?.max || 0 }); setSent(true); };
  if (sent) return <><h2>Sent to {builder.name}</h2><p>When they accept, a conversation opens in Messages. To see their side, switch to Builder at the top.</p><button type="button" className="primary" onClick={onClose}>Done</button></>;
  return (
    <>
      <h2>Send your plan to {builder.name}</h2>
      {ready.length === 0 ? <><p>You need a floor plan first.</p><button type="button" className="primary" onClick={() => navigate("/plan")}>New plan</button></> : <>
        <div className="picks" role="radiogroup" aria-label="Project">{ready.map((p) => <label key={p.id}><input type="radio" name="project" checked={p.id === chosen.id} onChange={() => setPick(p.id)} /><span>{p.name}</span>{already(p) && <small>{already(p).status === "approved" ? "Accepted" : "Sent"}</small>}</label>)}</div>
        <button type="button" className="primary" disabled={!!already(chosen)} onClick={send}>{already(chosen) ? "Already sent" : "Send request"}</button>
      </>}
    </>
  );
}

export default function Builders() {
  const [text, setText] = useState(""), [kind, setKind] = useState(SPECIALTIES[0]), [sort, setSort] = useState("near"), [asking, setAsking] = useState(null), dialog = useRef(null);
  const list = useMemo(() => { const q = text.trim().toLowerCase(); return BUILDERS.filter((b) => (kind === SPECIALTIES[0] || b.specialty === kind) && (!q || [b.name, b.company, b.location, ...b.tags].join(" ").toLowerCase().includes(q))).sort(SORTS[sort][1]); }, [text, kind, sort]);
  return (
    <div className="page">
      <header className="page-head"><div><h1>Find a builder</h1><p className="note">These are sample profiles, so you can try the full process.</p></div></header>
      <div className="filters">
        <input className="text-input" type="search" aria-label="Search builders" placeholder="Search by name, place or style" value={text} onChange={(e) => setText(e.target.value)} />
        <select className="select" aria-label="Specialty" value={kind} onChange={(e) => setKind(e.target.value)}>{SPECIALTIES.map((s) => <option key={s}>{s}</option>)}</select>
        <select className="select" aria-label="Sort" value={sort} onChange={(e) => setSort(e.target.value)}>{Object.entries(SORTS).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}</select>
      </div>
      {list.length === 0 && <div className="empty is-inline"><h2>No match</h2><p>Try a shorter search or all specialties.</p></div>}
      <ul className="rows">{list.map((b) => (
        <li key={b.id}><Avatar text={b.initials} />
          <div><h2>{b.name}</h2><p>{b.description}</p><p className="note row-facts"><Stars value={b.rating} /><span>{b.projectsCompleted} projects built</span><span>{b.location}, {b.distance}</span></p></div>
          <button type="button" className="outline" onClick={() => { setAsking(b); dialog.current.showModal(); }}>Send my plan</button></li>
      ))}</ul>
      <dialog ref={dialog} className="modal" onClose={() => setAsking(null)} onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}><div>{asking && <Ask builder={asking} onClose={() => dialog.current.close()} />}</div></dialog>
    </div>
  );
}
