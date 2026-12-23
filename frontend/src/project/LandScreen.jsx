import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { Slider, number } from "../ui/controls";
import { SETBACKS } from "../planner/planGenerator";
import { PlanBody } from "../planner/PlanDrawing";
import { useSavedPlan } from "../editor/useSavedPlan";
import { useProject } from "../hooks/useProjectStore";
import { useRecord } from "./useRecord";
import { NoPlan } from "./BuildScreen";
import "./project.css";

const SAN_ANTONIO = [29.4252, -98.4946];
const clamp = (v, a, b) => (b < a ? (a + b) / 2 : Math.min(b, Math.max(a, v)));

/** Pick where the home goes. The map needs the internet; everything else works without it. */
function SiteMap({ pin, onPin }) {
  const box = useRef(null), map = useRef(null), marker = useRef(null), pick = useRef(onPin), [offline, setOffline] = useState(false); pick.current = onPin;
  useEffect(() => {
    const m = (map.current = L.map(box.current, { zoomControl: false }).setView(pin ? [pin.lat, pin.lng] : SAN_ANTONIO, pin ? 15 : 11));
    L.control.zoom({ position: "bottomright" }).addTo(m);
    const tiles = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "© <a href='https://www.openstreetmap.org/copyright'>OpenStreetMap</a>" }).addTo(m);
    tiles.on("tileerror", () => setOffline(true)); tiles.on("tileload", () => setOffline(false));
    m.on("click", (e) => pick.current({ lat: +e.latlng.lat.toFixed(5), lng: +e.latlng.lng.toFixed(5) }));
    const watch = new ResizeObserver(() => m.invalidateSize()); watch.observe(box.current);
    return () => { watch.disconnect(); m.remove(); map.current = marker.current = null; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!pin) { marker.current?.remove(); marker.current = null; return; }
    if (!marker.current) marker.current = L.marker([pin.lat, pin.lng], { icon: L.divIcon({ className: "map-pin", iconSize: [22, 22], iconAnchor: [11, 11] }) }).addTo(map.current);
    else marker.current.setLatLng([pin.lat, pin.lng]);
  }, [pin?.lat, pin?.lng]); // eslint-disable-line react-hooks/exhaustive-deps
  return <div className="site-map"><div ref={box} />{offline && <p>The map needs an internet connection.</p>}</div>;
}

export default function LandScreen() {
  const { stories, params, saveParams } = useSavedPlan(), { projectId } = useProject(), [record, update] = useRecord(projectId), svg = useRef(null), drag = useRef(null), moved = useRef(null), [draft, setDraft] = useState(null);
  if (!stories) return <NoPlan />;
  if (record === undefined) return null;
  const story = stories[0], lot = params.lot || { width: 80, depth: 130 }, W = story.width, D = story.depth, set = SETBACKS;
  const range = { x: [set.side, lot.width - set.side - W], y: [set.front, lot.depth - set.rear - D] }, fitsW = range.x[1] >= range.x[0] - 0.05, fitsD = range.y[1] >= range.y[0] - 0.05, fits = fitsW && fitsD;
  const spot = draft || params.site || { x: (lot.width - W) / 2, y: set.front }, x = clamp(spot.x, ...range.x), y = clamp(spot.y, ...range.y);
  const cover = (story.rooms.reduce((n, r) => n + r.w * r.h, 0) / (lot.width * lot.depth)) * 100, setLot = (change) => saveParams({ lot: { ...lot, ...change } }), Y = (v) => lot.depth - v, pad = Math.max(lot.width, lot.depth) * 0.09;
  const at = (e) => { const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.current.getScreenCTM().inverse()); return { x: p.x, y: Y(p.y) }; };
  const text = Math.max(lot.width, lot.depth) * 0.026;
  return (
    <div className="land">
      <svg ref={svg} className="plan land-plan" viewBox={`${-pad} ${-pad} ${lot.width + pad * 2} ${lot.depth + pad * 2.2}`} role="img" aria-label="Your home on its lot. Drag the home to move it."
        onPointerMove={(e) => { if (!drag.current) return; const p = at(e); moved.current = { x: clamp(p.x - drag.current.x, ...range.x), y: clamp(p.y - drag.current.y, ...range.y) }; setDraft(moved.current); }}
        onPointerUp={() => { if (moved.current) saveParams({ site: moved.current }); drag.current = moved.current = null; setDraft(null); }}>
        <rect width={lot.width} height={lot.depth} className="land-lot" />
        <rect x={set.side} y={set.rear} width={Math.max(0, lot.width - set.side * 2)} height={Math.max(0, lot.depth - set.front - set.rear)} className="land-limit" data-bad={!fits || undefined} />
        <g className="land-home" transform={`translate(${x} ${Y(y + D)})`} onPointerDown={(e) => { e.preventDefault(); const p = at(e); svg.current.setPointerCapture(e.pointerId); drag.current = { x: p.x - x, y: p.y - y }; }}>
          <PlanBody story={story} Y={(v) => D - v} labels={false} furniture={false} /><rect width={W} height={D} fill="transparent" />
        </g>
        <text x={lot.width / 2} y={-pad * 0.4} fontSize={text} className="plan-size">{lot.width} ft</text>
        <text x={-pad * 0.4} y={lot.depth / 2} fontSize={text} className="plan-size" transform={`rotate(-90 ${-pad * 0.4} ${lot.depth / 2})`}>{lot.depth} ft</text>
        <text x={lot.width / 2} y={lot.depth + pad * 0.55} fontSize={text} className="plan-size">Street</text>
      </svg>
      <aside className="land-side" aria-label="Lot">
        <section>
          <h2 className="verdict" data-tone={fits ? "good" : "bad"}>{fits ? "Your home fits this lot" : `The home is ${[!fitsW && `${Math.ceil(range.x[0] - range.x[1])} ft too wide`, !fitsD && `${Math.ceil(range.y[0] - range.y[1])} ft too deep`].filter(Boolean).join(" and ")}`}</h2>
          <p className="note">It covers {Math.round(cover)}% of {number(lot.width * lot.depth)} sq ft. The dashed line keeps {set.front} ft clear in front and {set.side} ft on the other sides. Your city sets the real distances, so check before you buy.</p>
        </section>
        <Slider label="Lot width" value={lot.width} min={40} max={250} step={5} format={(v) => `${v} ft`} onChange={(width) => setLot({ width })} />
        <Slider label="Lot depth" value={lot.depth} min={80} max={300} step={5} format={(v) => `${v} ft`} onChange={(depth) => setLot({ depth })} />
        <label className="field"><span className="field-head"><span>Address</span></span><input className="text-input" defaultValue={record?.location?.address || ""} placeholder="Street and city" onBlur={(e) => update({ location: { ...(record?.location || {}), address: e.target.value.trim() } })} /></label>
        <SiteMap pin={record?.plot} onPin={(plot) => update({ plot })} />
        <p className="note">{record?.plot ? "Click the map to move the pin." : "Click the map to mark your lot."}</p>
      </aside>
    </div>
  );
}
