import { useEffect, useRef, useState } from "react";
import { findPlaces } from "./places";

/** Finds a Texas address, city or ZIP code as it is typed. */
export default function Search({ onPick, label = "Find an address in Texas" }) {
  const [text, setText] = useState(""), [list, setList] = useState(null), [at, setAt] = useState(0), box = useRef(null);
  useEffect(() => {
    if (text.trim().length < 3) { setList(null); return undefined; }
    const stop = new AbortController(), t = setTimeout(() => findPlaces(text, stop.signal).then((l) => { setList(l); setAt(0); }, () => !stop.signal.aborted && setList("error")), 280);
    return () => { clearTimeout(t); stop.abort(); };
  }, [text]);
  const choose = (p) => { setText(""); setList(null); onPick(p); };
  const keys = (e) => { if (!Array.isArray(list) || !list.length) return; if (e.key === "ArrowDown") { e.preventDefault(); setAt((at + 1) % list.length); } if (e.key === "ArrowUp") { e.preventDefault(); setAt((at + list.length - 1) % list.length); } if (e.key === "Enter") { e.preventDefault(); choose(list[at]); } if (e.key === "Escape") setList(null); };
  return (
    <div className="lot-search" ref={box}>
      <label htmlFor="lot-search" className="sr-only">{label}</label>
      <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4.5 4.5" /></svg>
      <input id="lot-search" className="text-input" autoComplete="off" role="combobox" aria-expanded={!!list} aria-controls="lot-results" aria-activedescendant={Array.isArray(list) && list.length ? `lot-${at}` : undefined} value={text} placeholder={label} onChange={(e) => setText(e.target.value)} onKeyDown={keys} />
      {list && <ul id="lot-results" role="listbox" className="lot-results">
        {list === "error" ? <li className="note">The search did not answer. Try again in a moment.</li> : list.length === 0 ? <li className="note">No match in Texas. Try a street and city.</li>
          : list.map((p, i) => <li key={p.id} id={`lot-${i}`} role="option" aria-selected={i === at}><button type="button" tabIndex={-1} data-on={i === at || undefined} onPointerEnter={() => setAt(i)} onClick={() => choose(p)}><span>{p.label.split(",")[0]}</span><small>{p.label.split(",").slice(1).join(",").trim()}</small></button></li>)}
      </ul>}
    </div>
  );
}
