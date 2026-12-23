import { useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { dollars, number } from "../ui/controls";
import { BUILDERS, SPECIALTIES, quoteFrom } from "../data/builders";
import { FINISHES } from "../planner/costEstimate";
import { planSchedule, priceBuild } from "../project/build";
import { builderRequestsApi, projectsApi } from "../services/api";
import { useProject } from "../hooks/useProjectStore";
import { storiesOf, useLive } from "../project/useRecord";
import "../project/project.css";
import "./people.css";

const miles = (b) => parseFloat(b.distance), ALL = SPECIALTIES[0];
const SORTS = { price: ["Lowest price", (a, b) => (a.quote?.average ?? 0) - (b.quote?.average ?? 0) || a.rate - b.rate], rated: ["Highest rated", (a, b) => b.rating - a.rating], near: ["Nearest", (a, b) => miles(a) - miles(b)], soon: ["Soonest start", (a, b) => a.wait - b.wait] };
export const Avatar = ({ text, hue }) => <span className="avatar" aria-hidden="true" style={hue == null ? undefined : { "--hue": hue }}>{text}</span>;
export const Stars = ({ value }) => <span className="stars" role="img" aria-label={`${value} out of 5`}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 2.7 5.8 6.3.8-4.6 4.3 1.2 6.3L12 17.1l-5.6 3.1 1.2-6.3L3 9.6l6.3-.8z" /></svg>{value.toFixed(1)}</span>;
const month = (d) => d.toLocaleDateString("en-US", { month: "long" });
const against = (v) => (Math.abs(v) < 0.005 ? "At the typical price" : `${Math.round(Math.abs(v) * 100)}% ${v < 0 ? "below" : "above"} typical`);

function Ask({ builder, project, requests, onClose }) {
  const [sent, setSent] = useState(false), navigate = useNavigate();
  if (!project) return <><h2>Send your plan to {builder.name}</h2><p>You need a floor plan first.</p><button type="button" className="primary" onClick={() => navigate("/plan")}>New plan</button></>;
  const send = async () => { await builderRequestsApi.create({ project_id: project.id, project_name: project.name, builder_id: builder.id, builder_name: builder.name, address: project.location?.address || "", budget: project.generate_params?.budget?.max || 0 }); setSent(true); };
  if (sent) return <><h2>Sent to {builder.name}</h2><p>When they accept, a conversation opens in Messages. To see their side, switch to Builder at the top.</p><button type="button" className="primary" onClick={onClose}>Done</button></>;
  const already = requests.find((r) => r.project_id === project.id && r.builder_id === String(builder.id) && r.status !== "denied");
  return <><h2>Send {project.name} to {builder.name}?</h2><p>They will see your floor plan, 3D home, budget{project.location?.address ? ", address" : ""} and choices.</p><button type="button" className="primary" disabled={!!already} onClick={send}>{already ? (already.status === "approved" ? "Already accepted" : "Already sent") : "Send my plan"}</button></>;
}

/** Up to three builders next to each other. */
function Compare({ list, onAsk }) {
  const best = (of, low = true) => { const v = list.map(of); return low ? Math.min(...v) : Math.max(...v); }, lowest = best((b) => b.quote?.average ?? 0), quickest = best((b) => b.quote?.months ?? 0), top = best((b) => b.rating, false);
  const rows = [["Average for this home", (b) => b.quote && dollars(b.quote.average), (b) => b.quote?.average === lowest], ["Usual range", (b) => b.quote && `${dollars(b.quote.low)} to ${dollars(b.quote.high)}`], ["Per square foot", (b) => b.quote && `$${Math.round(b.quote.perFoot)}`], ["Build time", (b) => b.quote && `${b.quote.months} months`, (b) => b.quote?.months === quickest], ["Can start", (b) => b.quote && month(b.quote.start)], ["Rating", (b) => <Stars value={b.rating} />, (b) => b.rating === top], ["Homes built", (b) => number(b.projectsCompleted)], ["Distance", (b) => b.distance], ["Included", (b) => <ul>{b.includes.map((t) => <li key={t}>{t}</li>)}</ul>]];
  return <><h2>Compare builders</h2><div className="compare"><table><thead><tr><td />{list.map((b) => <th key={b.id} scope="col" style={{ "--hue": b.hue }}><Avatar text={b.initials} hue={b.hue} />{b.name}</th>)}</tr></thead><tbody>{rows.map(([label, of, win]) => <tr key={label}><th scope="row">{label}</th>{list.map((b) => <td key={b.id} data-win={(win?.(b) && list.length > 1) || undefined}>{of(b) || "Not offered"}</td>)}</tr>)}</tbody><tfoot><tr><td />{list.map((b) => <td key={b.id}><button type="button" className="outline" onClick={() => onAsk(b)}>Send my plan</button></td>)}</tr></tfoot></table></div></>;
}

function BuilderCard({ b, scale, budget, picked, full, onPick, onAsk }) {
  const q = b.quote, place = (v) => `${((v - scale[0]) / (scale[1] - scale[0])) * 100}%`;
  return (
    <li className="shop-card" style={{ "--hue": b.hue }}>
      <div className="shop-photo"><img src={`/builders/${b.id}.jpg`} alt={`Sample ${b.look === "Workshop" ? "workshop" : "home"} by ${b.name}`} loading="lazy" width="720" height="450" /><span>{b.specialty}</span></div>
      <div className="shop-body">
        <header><Avatar text={b.initials} hue={b.hue} /><div><h2>{b.name}</h2><p className="note">{b.location}, {b.distance}</p></div><Stars value={b.rating} /></header>
        {q ? <div className="shop-price"><p><strong>{dollars(q.average)}</strong><span data-low={q.against < -0.005 || undefined}>{against(q.against)}</span></p>
          <small>Average for this home, ${Math.round(q.perFoot)} per sq ft</small>
          <div className="shop-range" role="img" aria-label={`Usually ${dollars(q.low)} to ${dollars(q.high)}`}><i style={{ left: place(q.low), right: `calc(100% - ${place(q.high)})` }} /><b style={{ left: place(q.average) }} />{budget > scale[0] && budget < scale[1] && <em style={{ left: place(budget) }} />}</div>
          <small className="shop-ends"><span>{dollars(q.low)}</span><span>{dollars(q.high)}</span></small></div> : <p className="shop-price">Does not build this kind of project.</p>}
        <p className="shop-about">{b.description}</p>
        <dl><div><dt>Build time</dt><dd>{q ? `${q.months} months` : "Not set"}</dd></div><div><dt>Can start</dt><dd>{q ? month(q.start) : "Not set"}</dd></div><div><dt>Built</dt><dd>{number(b.projectsCompleted)}</dd></div></dl>
        <ul>{b.includes.map((t) => <li key={t}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>{t}</li>)}</ul>
        <footer><button type="button" className="primary" onClick={() => onAsk(b)}>Send my plan</button><label><input type="checkbox" checked={picked} disabled={!picked && full} onChange={onPick} />Compare</label></footer>
      </div>
    </li>
  );
}

export default function Builders() {
  const { projectId } = useProject(), projects = useLive(() => projectsApi.list()), requests = useLive(() => builderRequestsApi.list());
  const [text, setText] = useState(""), [kind, setKind] = useState(ALL), [sort, setSort] = useState("price"), [chosen, setChosen] = useState(null), [picked, setPicked] = useState([]), [open, setOpen] = useState(null), dialog = useRef(null);
  const ready = (projects || []).filter(storiesOf), project = ready.find((p) => p.id === (chosen ?? projectId)) || ready[0], params = project?.generate_params || {}, budget = params.budget?.max || 0;
  const price = useMemo(() => project && priceBuild(storiesOf(project), params), [project]); // eslint-disable-line react-hooks/exhaustive-deps
  const all = useMemo(() => { const weeks = planSchedule(null).total; return BUILDERS.map((b) => ({ ...b, quote: price ? quoteFrom(b, price, weeks) : null })); }, [price]), able = price ? all.filter((b) => b.quote) : all;
  const kinds = [ALL, ...new Set(able.map((b) => b.specialty))], kindNow = kinds.includes(kind) ? kind : ALL, q = text.trim().toLowerCase();
  const list = able.filter((b) => (kindNow === ALL || b.specialty === kindNow) && (!q || [b.name, b.location, b.specialty, b.description, ...b.tags].join(" ").toLowerCase().includes(q))).sort(SORTS[sort][1]);
  const priced = able.filter((b) => b.quote), scale = priced.length ? [Math.min(...priced.map((b) => b.quote.low)) * 0.97, Math.max(...priced.map((b) => b.quote.high)) * 1.03] : [0, 1], mean = priced.length ? Math.round(priced.reduce((n, b) => n + b.quote.average, 0) / priced.length / 1000) * 1000 : 0, chosenOnes = able.filter((b) => picked.includes(b.id)).sort(SORTS[sort][1]);
  const show = (what) => { setOpen(what); if (!dialog.current.open) dialog.current.showModal(); };
  if (!projects || !requests) return null;
  return (
    <div className="page shop">
      <header className="shop-head">
        <div><h1>Find a builder</h1><p className="note">Sample builders with sample prices, so you can try the full process.</p></div>
        {project && <div className="shop-for">
          <label>Prices for {ready.length > 1 ? <select className="select" value={project.id} onChange={(e) => { setChosen(e.target.value); setPicked([]); }}>{ready.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select> : <b>{project.name}</b>}</label>
          <p className="note">{number(price.sqft)} sq ft{price.commercial ? "" : `, ${FINISHES[params.finish || "standard"].label.toLowerCase()} finishes`}</p>
        </div>}
        {project && <dl><div><dt>Average of {priced.length === 1 ? "one builder" : `${priced.length} builders`}</dt><dd>{dollars(mean)}</dd></div>{budget > 0 && <div><dt>Your budget</dt><dd>{dollars(budget)}</dd></div>}</dl>}
      </header>
      <div className="shop-filters">
        <div className="chips" role="group" aria-label="Specialty">{kinds.map((s) => <button key={s} type="button" aria-pressed={kindNow === s} onClick={() => setKind(s)}>{s === ALL ? "All" : s}</button>)}</div>
        <input className="text-input" type="search" aria-label="Search builders" placeholder="Search" value={text} onChange={(e) => setText(e.target.value)} />
        <select className="select" aria-label="Sort" value={sort} onChange={(e) => setSort(e.target.value)}>{Object.entries(SORTS).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}</select>
      </div>
      {list.length === 0 && <div className="empty is-inline"><h2>No match</h2><p>Try a shorter search or all specialties.</p></div>}
      <ul className="shop-grid">{list.map((b) => <BuilderCard key={b.id} b={b} scale={scale} budget={budget} picked={picked.includes(b.id)} full={picked.length >= 3} onPick={() => setPicked(picked.includes(b.id) ? picked.filter((id) => id !== b.id) : [...picked, b.id])} onAsk={(x) => show({ ask: x })} />)}</ul>
      <p className="note page-foot">{price ? "Each price is the middle of the estimate for your home, moved up or down by that builder’s sample price level. The dark line shows your budget. " : ""}Real builders will set their own prices. Pictures are homes drawn by this app.</p>
      {chosenOnes.length > 0 && <div className="shop-bar" role="status"><div>{chosenOnes.map((b) => <Avatar key={b.id} text={b.initials} hue={b.hue} />)}</div><span>{chosenOnes.length === 1 ? "Pick one more to compare" : `${chosenOnes.length} builders picked`}</span><button type="button" className="quiet" onClick={() => setPicked([])}>Clear</button><button type="button" className="primary" disabled={chosenOnes.length < 2} onClick={() => show({ compare: true })}>Compare</button></div>}
      <dialog ref={dialog} className={`modal${open?.compare ? " is-wide" : ""}`} onClose={() => setOpen(null)} onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}><div>{open?.compare ? <Compare list={chosenOnes} onAsk={(x) => show({ ask: x })} /> : open?.ask && <Ask builder={open.ask} project={project} requests={requests} onClose={() => dialog.current.close()} />}</div></dialog>
    </div>
  );
}
