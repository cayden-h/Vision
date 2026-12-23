import { Suspense, forwardRef, lazy, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { Segmented } from "../ui/controls";
import { PlanThumb } from "../planner/PlanDrawing";
import "./house.css";

const HouseScene = lazy(() => import("./HouseScene"));

/** Small plan in the corner. Shows where you are, and takes you to any room you click. */
function Map({ story, me, level, onGo }) {
  return (
    <div className="walk-map" aria-label="Map. Click a room to go there.">
      <PlanThumb plan={story}>{(Y, span) => (
        <>
          {story.rooms.map((r, i) => <rect key={r.id || i} x={r.x} y={Y(r.y + r.h)} width={r.w} height={r.h} className="walk-room" onClick={() => onGo({ level, room: i })}><title>{r.label}</title></rect>)}
          {me && me.level === level && <g className="walk-me" transform={`translate(${me.x} ${Y(me.y)}) rotate(${(-me.yaw * 180) / Math.PI})`} pointerEvents="none"><path d={`M0 0 L${-span * 0.07} ${-span * 0.13} A ${span * 0.15} ${span * 0.15} 0 0 1 ${span * 0.07} ${-span * 0.13} Z`} className="walk-view" /><circle r={span * 0.022} className="walk-dot" /></g>}
        </>
      )}</PlanThumb>
    </div>
  );
}

const ARROWS = [["f", "Walk forward", "M12 19V6M6 11.5 12 5.5l6 6"], ["tl", "Turn left", "M9.5 6 4.5 11l5 5M5 11h8.5a5.5 5.5 0 0 1 5.5 5.5V18"], ["b", "Walk back", "M12 5v13M6 12.5l6 6 6-6"], ["tr", "Turn right", "m14.5 6 5 5-5 5M19 11h-8.5A5.5 5.5 0 0 0 5 16.5V18"]];
/** Hold a button to move, for touch screens and anyone who does not want to use the keyboard. */
export function MovePad({ pad }) {
  const hold = (key, on) => (e) => { if (on) e.currentTarget.setPointerCapture?.(e.pointerId); pad.current[key] = on; };
  useEffect(() => { const held = pad.current, clear = () => Object.keys(held).forEach((k) => { held[k] = false; }); window.addEventListener("blur", clear); return () => { clear(); window.removeEventListener("blur", clear); }; }, [pad]);
  const byKey = (key, on) => (e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); pad.current[key] = on; } };
  return (
    <div className="walk-pad" role="group" aria-label="Move">
      {ARROWS.map(([key, label, d]) => <button key={key} type="button" aria-label={label} title={label} className={`pad-${key}`} onPointerDown={hold(key, true)} onPointerUp={hold(key, false)} onPointerCancel={hold(key, false)} onKeyDown={byKey(key, true)} onKeyUp={byKey(key, false)} onContextMenu={(e) => e.preventDefault()}><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg></button>)}
    </div>
  );
}

/** The home in 3D, from outside, from above or on foot. */
const HouseViewer = forwardRef(function HouseViewer({ stories, startWalking = false }, ref) {
  const [mode, setMode] = useState(startWalking ? "walk" : "orbit"), [view, setView] = useState("front"), [roof, setRoof] = useState(true), [level, setLevel] = useState(null), [me, setMe] = useState(null), [jump, setJump] = useState(null), [mapLevel, setMapLevel] = useState(0), [hint, setHint] = useState(true), [tour, setTour] = useState(false), [full, setFull] = useState(false);
  const pad = useRef({}), frame = useRef(null);
  const model = useDeferredValue(useMemo(() => ({ stories }), [stories])), top = stories.length - 1, onMap = Math.min(mapLevel, top), walking = mode === "walk";
  const onMove = useCallback((p) => { setMe(p); setMapLevel(p.level); }, []);
  useEffect(() => { if (mode !== "walk") return undefined; setHint(true); const t = setTimeout(() => setHint(false), 7000); return () => clearTimeout(t); }, [mode]);
  useEffect(() => { const on = () => setFull(document.fullscreenElement === frame.current); document.addEventListener("fullscreenchange", on); return () => document.removeEventListener("fullscreenchange", on); }, []);
  const enter = (withTour) => { setTour(withTour); setMode("walk"); };
  const leave = () => { setTour(false); setMode("orbit"); setFull(false); if (document.fullscreenElement) document.exitFullscreen(); };
  // Phones and some browsers refuse real full screen, so fill the window instead.
  const fill = async () => {
    if (document.fullscreenElement) { document.exitFullscreen(); return; }
    if (full) { setFull(false); return; }
    try { await frame.current.requestFullscreen(); } catch { setFull(true); }
  };
  useEffect(() => { if (!full) return undefined; const esc = (e) => { if (e.key === "Escape") setFull(false); }; window.addEventListener("keydown", esc); return () => window.removeEventListener("keydown", esc); }, [full]);
  const go = (to) => { setTour(false); setJump(to); };
  const room = walking && me && stories[me.level]?.rooms.find((r) => me.x > r.x && me.x < r.x + r.w && me.y > r.y && me.y < r.y + r.h);
  const show = (next) => { if (next === "open") { setRoof(false); setLevel((l) => l ?? top); setView("above"); } else { setRoof(true); setLevel(null); setView(next); } };
  const goFloor = (l) => { setMapLevel(l); const i = stories[l].rooms.findIndex((r) => ["living", "hallway"].includes(r.type)); go({ level: l, room: Math.max(0, i) }); };
  const floors = stories.map((_, i) => ({ value: i, label: `Floor ${i + 1}` }));
  return (
    <div className={full ? "house-view is-full" : "house-view"} ref={frame}>
      <Suspense fallback={null}><HouseScene ref={ref} plan={model} mode={mode} view={view} roof={roof} level={level == null ? null : Math.min(level, top)} jump={jump} onMove={onMove} pad={pad} tour={tour} onTourEnd={() => setTour(false)} /></Suspense>
      {walking ? (
        <div className="walk-bar">
          <strong aria-live="polite">{me ? room?.label || "Outside" : ""}</strong>
          <button type="button" aria-pressed={tour} onClick={() => setTour(!tour)}>{tour ? "Stop tour" : "Take a tour"}</button>
          <button type="button" onClick={fill}>{full ? "Exit full screen" : "Full screen"}</button>
          <button type="button" className="walk-leave" onClick={leave}>Go outside</button>
        </div>
      ) : (
        <div className="walk-start"><button type="button" className="walk-in" onClick={() => enter(false)}>Walk inside</button><button type="button" onClick={() => enter(true)}>Take a tour</button></div>
      )}
      {!walking && (
        <div className="house-views">
          <Segmented hideLabel label="Camera" value={roof ? view : "open"} onChange={show} options={[{ value: "front", label: "Front" }, { value: "back", label: "Back" }, { value: "open", label: "No roof" }]} />
          {!roof && top > 0 && <Segmented hideLabel label="Floor" value={Math.min(level ?? top, top)} onChange={setLevel} options={floors} />}
        </div>
      )}
      {walking && (
        <>
          <div className="walk-left">{hint && !tour && <p className="walk-hint">Drag to look around. Move with W A S D, the arrow keys, these buttons, or click the floor.</p>}<MovePad pad={pad} /></div>
          <div className="walk-corner">
            {top > 0 && <Segmented hideLabel label="Floor" value={onMap} onChange={goFloor} options={floors} />}
            <Map story={stories[onMap]} level={onMap} me={me} onGo={go} />
          </div>
        </>
      )}
    </div>
  );
});
export default HouseViewer;
