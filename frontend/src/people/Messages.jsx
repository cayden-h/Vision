import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Segmented } from "../ui/controls";
import { chatApi } from "../services/api";
import { useLive } from "../project/useRecord";
import { useUserType } from "../context/UserTypeContext";
import { Avatar } from "./Builders";
import "../project/project.css";
import "./people.css";

const when = (iso) => { const d = new Date(iso), same = d.toDateString() === new Date().toDateString(); return d.toLocaleString("en-US", same ? { hour: "numeric", minute: "2-digit" } : { month: "short", day: "numeric" }); };
const initials = (name) => name.split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase();

function Thread({ conv, role, archived, onGone }) {
  const list = useLive(() => chatApi.getMessages(conv.id), [conv.id]), end = useRef(null), [text, setText] = useState(""), [sure, setSure] = useState(false);
  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [list?.length]);
  const send = (e) => { e.preventDefault(); if (!text.trim()) return; chatApi.sendMessage(conv.id, text, role); setText(""); };
  return (
    <section className="thread" aria-label={conv.project_name}>
      <header><button type="button" className="quiet thread-back" onClick={onGone}>Back</button><div><h2>{role === "builder" ? conv.project_name : conv.builder_name}</h2><p className="note">{role === "builder" ? "Client" : conv.project_name}</p></div>
        <div className="page-actions">{sure ? <><button type="button" className="quiet" onClick={() => setSure(false)}>Keep</button><button type="button" className="quiet is-danger" onClick={() => { chatApi.deleteConversation(conv.id, role); onGone(); }}>Delete for good</button></> : <><button type="button" className="quiet" onClick={() => { archived ? chatApi.unarchiveConversation(conv.id, role) : chatApi.archiveConversation(conv.id, role); onGone(); }}>{archived ? "Move to active" : "Archive"}</button><button type="button" className="quiet" onClick={() => setSure(true)}>Delete</button></>}</div></header>
      <div className="bubbles" role="log">{(list || []).map((m) => <div key={m.id} data-mine={m.sender_role === role || undefined}><p>{m.text}</p><time dateTime={m.created_at}>{when(m.created_at)}</time></div>)}<span ref={end} /></div>
      <form onSubmit={send}><input className="text-input" aria-label="Message" placeholder="Write a message" value={text} onChange={(e) => setText(e.target.value)} maxLength={1000} /><button type="submit" className="primary" disabled={!text.trim()}>Send</button></form>
    </section>
  );
}

export default function Messages() {
  const { isBuilder } = useUserType(), role = isBuilder ? "builder" : "homeowner", { state } = useLocation(), navigate = useNavigate();
  const [box, setBox] = useState("active"), [query, setQuery] = useState(""), [open, setOpen] = useState(null);
  const list = useLive(() => (box === "active" ? chatApi.listConversations(role) : chatApi.listArchived(role)), [box, role]);
  if (!list) return null;
  const shown = list.filter((c) => `${c.project_name} ${c.builder_name}`.toLowerCase().includes(query.trim().toLowerCase())), conv = list.find((c) => c.id === open) || (open === null && (list.find((c) => c.project_id === state?.project) || (window.innerWidth > 860 && shown[0])));
  return (
    <div className="messages" data-open={conv ? "" : undefined}>
      <aside><Segmented hideLabel label="Folder" value={box} onChange={(b) => { setBox(b); setOpen(null); }} options={[{ value: "active", label: "Active" }, { value: "archived", label: "Archived" }]} />
        {list.length > 3 && <input className="text-input" type="search" aria-label="Search messages" placeholder="Search" value={query} onChange={(e) => setQuery(e.target.value)} />}
        {shown.map((c) => { const name = isBuilder ? c.project_name : c.builder_name; return <button key={c.id} type="button" aria-current={c.id === conv?.id || undefined} onClick={() => setOpen(c.id)}><Avatar text={initials(name)} /><span><b>{name}</b><small>{isBuilder ? "Client" : c.project_name}</small></span><time>{when(c.last_message_at)}</time></button>; })}
      </aside>
      {conv ? <Thread key={conv.id} conv={conv} role={role} archived={box === "archived"} onGone={() => setOpen(list.length > 1 && window.innerWidth > 860 ? null : "")} />
        : <div className="empty"><h2>{box === "archived" ? "Nothing archived" : "No messages yet"}</h2><p>{isBuilder ? "A conversation opens when you accept a request." : "A conversation opens when a builder accepts your plan."}</p>{box === "active" && <button type="button" className="primary" onClick={() => navigate(isBuilder ? "/builderrequests" : "/browse")}>{isBuilder ? "See requests" : "Find a builder"}</button>}</div>}
    </div>
  );
}
