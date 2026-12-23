import { useEffect, useState } from "react";
import { drawElevations } from "./elevation";
import { ftIn } from "./marks";

const NAMES = [["front", "Front, from the street"], ["back", "Back"], ["left", "Left side"], ["right", "Right side"]];

function View({ view, levels, ground, top, name }) {
  const w = view.x1 - view.x0, h = view.y1 - view.y0, s = Math.max(1, w / 62), Y = (y) => view.y1 - y, marks = [...levels, { y: top, label: "Top of roof" }], left = view.x0 - 9.5 * s, base = Y(ground);
  let last = Infinity;
  return (
    <figure>
      <figcaption>{name}</figcaption>
      <svg className="plan" viewBox={`${left - 0.5} ${-1.5 * s} ${w + 10.5 * s + 0.5} ${h + 5.5 * s}`} role="img" aria-label={`${name}. ${ftIn(top - ground)} from the ground to the top of the roof.`}>
        <image href={view.src} x={view.x0} y={0} width={w} height={h} />
        <path d={`M ${left} ${base} H ${view.x1 + s}`} className="sheet-ground" />
        {marks.map((m) => {
          const y = Y(m.y), shown = last - y > 1.9 * s; if (shown) last = y;
          return <g key={m.label}><path d={`M ${left} ${y} H ${view.x0 - 0.3}`} className="sheet-level" />{shown && <text x={left} y={y - 0.55 * s} fontSize={0.95 * s} className="sheet-level-text">{m.label} <tspan>{ftIn(m.y - ground)}</tspan></text>}</g>;
        })}
        <g className="plan-dimension"><path d={`M ${-view.half} ${base + 1.8 * s} H ${view.half} M ${-view.half} ${base + 1.2 * s} v ${1.2 * s} M ${view.half} ${base + 1.2 * s} v ${1.2 * s}`} /></g>
        <text x={0} y={base + 3 * s} fontSize={s} className="plan-size">{ftIn(view.half * 2)}</text>
      </svg>
    </figure>
  );
}

export default function Elevations({ stories }) {
  const [drawn, setDrawn] = useState(null);
  useEffect(() => { let live = true; const t = setTimeout(() => { try { const d = drawElevations(stories); if (live) setDrawn(d); } catch { if (live) setDrawn({ failed: true }); } }, 30); return () => { live = false; clearTimeout(t); }; }, [stories]);
  if (drawn?.failed) return <p className="note">This browser could not draw the outside views. The 3D home tab shows every side.</p>;
  return <div className="sheet-sides">{NAMES.map(([side, name]) => (drawn ? <View key={side} view={drawn.views[side]} levels={drawn.levels} ground={drawn.ground} top={drawn.top} name={name} /> : <figure key={side} className="is-waiting"><figcaption>{name}</figcaption></figure>))}</div>;
}
