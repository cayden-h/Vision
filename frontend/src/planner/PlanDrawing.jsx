/** Clean SVG floor plan, shared by the planner, the editor, the walk map and project cards. The street is at the bottom. */
import { useMemo } from "react";
import { alongX, normaliseStory, wallPieces } from "../house/walls";
import { itemType } from "../house/furniture";
import "../ui/controls.css";

const PAD = 7;
/** The drawing is laid out for a home about this wide, then scaled for bigger buildings. */
const BASE_SPAN = 62;

export function Opening({ o, Y, wide = 0 }) {
  const h = alongX(o), cx = o.x, cy = Y(o.y), half = o.width / 2;
  const line = (offset, props) => (h ? <line x1={cx - half} x2={cx + half} y1={cy + offset} y2={cy + offset} {...props} /> : <line y1={cy - half} y2={cy + half} x1={cx + offset} x2={cx + offset} {...props} />);
  const gap = o.isExterior === false ? 0.6 : 0.95, target = wide > 0 && line(0, { className: "plan-hit", strokeWidth: wide });
  const wrap = (children) => <g>{line(0, { className: "plan-gap", strokeWidth: gap })}{children}{target}</g>;
  if (o.type === "window") return wrap(<>{line(-0.24, { className: "plan-thin" })}{line(0, { className: "plan-thin" })}{line(0.24, { className: "plan-thin" })}</>);
  if (o.isGarageDoor) return wrap(line(0, { className: "plan-thin", strokeDasharray: "0.9 0.5" }));
  if (o.open) return wrap(null);
  if (o.glass) return wrap(<>{line(-0.15, { className: "plan-thin", strokeDasharray: `${half} ${half}` })}{line(0.15, { className: "plan-thin", strokeDasharray: `0 ${half} ${half}` })}</>);
  // Doors open into their own room, except in suites where the bedroom has more space.
  const own = o.side === "bottom" || o.side === "left" ? 1 : -1, into = o.swingOut ? -own : own, w = o.width;
  const d = h ? `M ${cx - half} ${cy} v ${into * w} A ${w} ${w} 0 0 ${into > 0 ? 0 : 1} ${cx + half} ${cy}` : `M ${cx} ${cy - half} h ${into * w} A ${w} ${w} 0 0 ${into > 0 ? 1 : 0} ${cx} ${cy + half}`;
  return wrap(<path d={d} className="plan-thin" />);
}

/** Plan symbol for a piece of furniture, drawn with its front toward the bottom, then turned. */
function Symbol({ type, w, d }) {
  const r = (x, y, a, b, k = 0.2) => <rect x={x} y={y} width={Math.max(0.1, a)} height={Math.max(0.1, b)} rx={k} />;
  switch (type) {
    case "bed": return <>{r(0, 0, w, d, 0.3)}{r(w * 0.08, 0.35, w * 0.38, 1.2, 0.3)}{r(w * 0.54, 0.35, w * 0.38, 1.2, 0.3)}<path d={`M0 ${d * 0.33} H${w}`} /></>;
    case "sofa": case "armchair": return <>{r(0, 0, w, d, 0.4)}<path d={`M0.55 ${d} V0.8 H${w - 0.55} V${d}`} /></>;
    case "table": { const n = Math.max(1, Math.floor((w - 0.6) / 2)); return <>{Array.from({ length: n }, (_, i) => { const x = (w / n) * (i + 0.5) - 0.65; return <g key={i}>{r(x, 0, 1.3, 1.4, 0.3)}{r(x, d - 1.4, 1.3, 1.4, 0.3)}</g>; })}{r(0, 1.3, w, d - 2.6, 0.2)}</>; }
    case "toilet": return <>{r(0.1, 0, w - 0.2, 0.75, 0.15)}<ellipse cx={w / 2} cy={d * 0.62} rx={w * 0.38} ry={d * 0.35} /></>;
    case "tub": return <>{r(0, 0, w, d, 0.2)}{r(0.3, 0.3, w - 0.6, d - 0.6, 0.8)}</>;
    case "shower": return <>{r(0, 0, w, d, 0.1)}<path d={`M0 0 L${w} ${d} M${w} 0 L0 ${d}`} /></>;
    case "vanity": case "sink": return <>{r(0, 0, w, d, 0.1)}<ellipse cx={w / 2} cy={d / 2} rx={Math.min(0.8, w * 0.3)} ry={d * 0.27} /></>;
    case "oven": return <>{r(0, 0, w, d, 0.1)}{[0.28, 0.72].flatMap((a) => [0.3, 0.7].map((b) => <circle key={`${a}${b}`} cx={w * a} cy={d * b} r={0.32} />))}</>;
    case "washer": case "dryer": return <>{r(0, 0, w, d, 0.15)}<circle cx={w / 2} cy={d / 2} r={w * 0.33} /></>;
    case "plant": case "lamp": return <><circle cx={w / 2} cy={d / 2} r={w / 2} /><circle cx={w / 2} cy={d / 2} r={w / 5} /></>;
    case "desk": return <>{r(0, 0, w, 2.3, 0.1)}<circle cx={w / 2} cy={d - 1} r={0.85} /></>;
    case "car": return <>{r(0, 0, w, d, 1.2)}{r(0.7, d * 0.25, w - 1.4, d * 0.5, 0.7)}</>;
    case "fridge": return <>{r(0, 0, w, d, 0.1)}<path d={`M0 ${d - 0.35} H${w}`} /></>;
    case "wardrobe": return <>{r(0, 0, w, d, 0.05)}<path d={`M0 ${d / 2} H${w}`} strokeDasharray="0.3 0.3" /></>;
    case "rug": return r(0, 0, w, d, 0.1);
    default: return r(0, 0, w, d, 0.12);
  }
}
const ANGLE = { top: 180, bottom: 0, left: 90, right: -90 };
export function Furniture({ it, Y }) {
  if (it.type === "note") return <text x={it.x + it.w / 2} y={Y(it.y + it.h / 2)} fontSize={1.1} className="plan-note">{it.text || "Note"}</text>;
  const face = it.face || "top", sideways = face === "left" || face === "right", w = sideways ? it.h : it.w, d = sideways ? it.w : it.h, type = itemType(it);
  // The street is drawn at the bottom, so a piece facing "top" of the plan faces down on screen.
  const turn = ANGLE[face === "top" ? "bottom" : face === "bottom" ? "top" : face];
  return <g className={`plan-item ${type === "rug" ? "is-rug" : ""}`} transform={`translate(${it.x + it.w / 2} ${Y(it.y + it.h / 2)}) rotate(${turn}) translate(${-w / 2} ${-d / 2})`}><Symbol type={type} w={w} d={d} /></g>;
}

export function RoomLabel({ r, Y, scale, size: showDims = true }) {
  if (!r.label || r.type === "stair" || (r.type === "entry" && r.h < 7)) return null;
  const cx = r.x + r.w / 2, cy = Y(r.y + r.h / 2), words = r.label.split(" "), longest = Math.max(...words.map((w) => w.length)), one = r.label.length, base = 1.35 * scale, unit = 0.56;
  const vertical = r.h > r.w * 1.6 && one * unit * base > r.w - 1, across = vertical ? r.h : r.w, down = vertical ? r.w : r.h;
  const wrap = one * unit * base > across - 1 && words.length > 1 && down > 5, size = Math.min(base, (across - 1) / ((wrap ? longest : one) * unit), down * 0.42);
  if (size < 0.72 * scale) return null;
  const lines = wrap ? words : [r.label], dims = showDims && !vertical && r.w >= 8 * scale && r.h >= 5 * scale + 2.5, start = cy - ((lines.length + (dims ? 1 : 0) - 1) * size * 1.25) / 2;
  return (
    <g transform={vertical ? `rotate(-90 ${cx} ${cy})` : undefined} pointerEvents="none">
      {lines.map((text, i) => <text key={i} x={cx} y={start + i * size * 1.25} fontSize={size} className="plan-label">{text}</text>)}
      {dims && <text x={cx} y={start + lines.length * size * 1.25} fontSize={size * 0.86} className="plan-size">{Math.round(r.w)} × {Math.round(r.h)}</text>}
    </g>
  );
}

export function Stairs({ r, Y }) {
  const tall = r.h >= r.w, count = Math.floor(tall ? r.h : r.w);
  return Array.from({ length: count }, (_, i) => { const at = ((i + 0.5) * (tall ? r.h : r.w)) / count; return tall ? <line key={i} x1={r.x + 0.3} x2={r.x + r.w - 0.3} y1={Y(r.y + at)} y2={Y(r.y + at)} className="plan-thin" /> : <line key={i} x1={r.x + at} x2={r.x + at} y1={Y(r.y + 0.3)} y2={Y(r.y + r.h - 0.3)} className="plan-thin" />; });
}

export function Walls({ rooms, Y }) {
  const pieces = useMemo(() => wallPieces(rooms), [rooms]);
  return pieces.map((p, i) => <line key={i} className={p.exterior ? "plan-wall is-outside" : "plan-wall"} {...(p.axis === "h" ? { x1: p.a, x2: p.b, y1: Y(p.at), y2: Y(p.at) } : { x1: p.at, x2: p.at, y1: Y(p.a), y2: Y(p.b) })} />);
}

/** The plan itself, without a frame, so other drawings can add to it. */
export function PlanBody({ story, Y, scale = 1, labels = true, furniture = true }) {
  const items = (story.placed_items || []).filter((it) => !it.isRoom && !["door", "window", "stair"].includes(it.type));
  return (
    <>
      {story.rooms.map((r, i) => <rect key={r.id || i} x={r.x} y={Y(r.y + r.h)} width={r.w} height={r.h} className={`plan-room ${r.type === "garage" ? "is-service" : ""}`} />)}
      {furniture && items.map((it, i) => <Furniture key={it.id || i} it={it} Y={Y} />)}
      {story.rooms.filter((r) => r.type === "stair").map((r, i) => <Stairs key={i} r={r} Y={Y} />)}
      <Walls rooms={story.rooms} Y={Y} />
      {[...story.doors, ...story.windows.map((w) => ({ ...w, type: "window" }))].map((o, i) => <Opening key={o.id || i} o={o} Y={Y} />)}
      {labels && story.rooms.map((r, i) => <RoomLabel key={r.id || i} r={r} Y={Y} scale={scale} />)}
    </>
  );
}

/** Small picture of a plan for cards and maps. */
export function PlanThumb({ plan, children, furniture = false }) {
  const story = useMemo(() => normaliseStory(plan), [plan]);
  const w = Math.max(plan.width || 0, ...story.rooms.map((r) => r.x + r.w)), d = Math.max(plan.depth || 0, ...story.rooms.map((r) => r.y + r.h)), Y = (y) => d - y;
  return <svg className="plan" viewBox={`-1 -1 ${w + 2} ${d + 2}`} aria-hidden="true"><PlanBody story={story} Y={Y} labels={false} furniture={furniture} />{children?.(Y, Math.max(w, d))}</svg>;
}

export default function PlanDrawing({ story, title }) {
  const { width, depth, rooms } = story, Y = (y) => depth - y, s = Math.max(1, Math.max(width, depth * 1.35) / BASE_SPAN), pad = PAD * s;
  return (
    <svg className="plan" viewBox={`${-pad} ${-pad} ${width + pad * 2} ${depth + pad * 2}`} role="img" aria-label={`${title}: ${rooms.filter((r) => r.label).map((r) => r.label).join(", ")}`}>
      <PlanBody story={story} Y={Y} scale={s} />
      <Dimensions width={width} depth={depth} s={s} />
    </svg>
  );
}
/** Overall width and depth of one floor, with the street marked. `x` and `top` move it to where the floor sits. */
export function Dimensions({ width, depth, s, x = 0, top = 0, street = depth }) {
  return (
    <g transform={x || top ? `translate(${x} ${top})` : undefined}>
      <g className="plan-dimension"><path d={`M 0 ${-2.6 * s} H ${width} M 0 ${-3.4 * s} v ${1.6 * s} M ${width} ${-3.4 * s} v ${1.6 * s}`} /><path d={`M ${-2.6 * s} 0 V ${depth} M ${-3.4 * s} 0 h ${1.6 * s} M ${-3.4 * s} ${depth} h ${1.6 * s}`} /></g>
      <text x={width / 2} y={-4.8 * s} fontSize={1.5 * s} className="plan-size">{Math.round(width)} ft</text>
      <text x={-4.8 * s} y={depth / 2} fontSize={1.5 * s} className="plan-size" transform={`rotate(-90 ${-4.8 * s} ${depth / 2})`}>{Math.round(depth)} ft</text>
      <text x={width / 2} y={street - top + 4.4 * s} fontSize={1.3 * s} className="plan-size">Street</text>
    </g>
  );
}
