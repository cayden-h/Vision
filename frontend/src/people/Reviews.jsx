import { useState } from "react";
import { reviewsApi } from "../services/localStore";
import { useLive } from "../project/useRecord";
import { Stars } from "./Builders";
import "../project/project.css";
import "./people.css";

function Review({ r }) {
  const [text, setText] = useState(null);
  return (
    <li><div><h2>{r.client} <Stars value={r.rating} /></h2><p>“{r.text}”</p>
      {r.reply && text === null && <p className="reply"><b>Your reply</b>{r.reply}</p>}
      {text === null ? <button type="button" className="text-link" onClick={() => setText(r.reply || "")}>{r.reply ? "Edit reply" : "Reply"}</button>
        : <form className="card-form" onSubmit={(e) => { e.preventDefault(); reviewsApi.reply(r.id, text.trim()); setText(null); }}><input className="text-input" aria-label={`Reply to ${r.client}`} autoFocus value={text} maxLength={300} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === "Escape" && setText(null)} /><button type="submit" className="primary">Save</button></form>}</div>
      <time className="note">{r.date}</time></li>
  );
}
export default function Reviews() {
  const list = useLive(() => reviewsApi.list());
  if (!list) return null;
  return <div className="page is-narrow"><header className="page-head"><div><h1>Reviews</h1><p className="note">Sample reviews, to show how this page works.</p></div><span className="score"><Stars value={list.reduce((n, r) => n + r.rating, 0) / list.length} /></span></header><ul className="rows">{list.map((r) => <Review key={r.id} r={r} />)}</ul></div>;
}
