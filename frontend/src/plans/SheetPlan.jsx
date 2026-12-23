/** One floor drawn for a builder: every size, every mark, every fixture. The street is at the bottom. */
import { PlanBody } from "../planner/PlanDrawing";
import { alongX, bounds, roomAt } from "../house/walls";
import { number } from "../ui/controls";
import { ftIn, wallStops } from "./marks";

const WIDE = 0.55; // width of a letter next to its height

function Label({ r, Y, s, doors }) {
  if (!r.label) return null;
  const upright = r.h > r.w * 1.5 && r.w < 9 * s, across = (upright ? r.h : r.w) - 0.9, down = (upright ? r.w : r.h) - 0.7, words = r.label.split(" "), size = `${ftIn(r.w)} × ${ftIn(r.h)}`, area = `${number(r.w * r.h)} sq ft`;
  // The fullest label that stays readable wins. Small rooms fall back to the name, and the room list has the rest.
  const tries = [[[r.label], [size, area]], [words, [size, area]], [[r.label], [size]], [words, [size]], [[r.label], []], [words, []]];
  const fit = ([name, rest]) => Math.min(1.25 * s, ...name.map((t) => across / (t.length * WIDE)), ...rest.map((t) => across / (t.length * WIDE * 0.82)), down / ((name.length + rest.length * 0.86) * 1.22));
  const pick = tries.find((t) => fit(t) >= 0.85 * s) || [...tries].sort((a, b) => fit(b) - fit(a))[0], f = Math.max(0.5 * s, fit(pick)), lines = [...pick[0].map((t) => [t, f, "plan-label"]), ...pick[1].map((t) => [t, f * 0.82, "plan-size"])];
  // In a long, low room such as a hall, the name slides along to a stretch of wall with no door mark.
  const wide = Math.max(...lines.map(([t, h]) => t.length * WIDE * h)) / 2, mid = r.x + r.w / 2, busy = doors.filter((d) => alongX(d) && (Math.abs(d.y - r.y) < 0.6 || Math.abs(d.y - r.y - r.h) < 0.6)).map((d) => d.x);
  const free = (x) => x - wide > r.x + 0.4 && x + wide < r.x + r.w - 0.4 && busy.every((d) => Math.abs(d - x) > wide + 1.1 * s), slide = !upright && r.h < 7 * s ? Array.from({ length: 60 }, (_, i) => mid + (i % 2 ? 1 : -1) * Math.ceil(i / 2)).find(free) : undefined;
  const cx = slide ?? mid, cy = Y(r.y + r.h / 2), total = lines.reduce((n, l) => n + l[1] * 1.22, 0); let y = cy - total / 2;
  return <g transform={upright ? `rotate(-90 ${cx} ${cy})` : undefined}>{lines.map(([t, h, c], i) => { y += h * 1.22; return <text key={i} x={cx} y={y - h * 0.61} fontSize={h} className={c}>{t}</text>; })}</g>;
}

/** A row of sizes along one side, from wall to wall. */
function Chain({ stops, line, side, s }) {
  const flat = side === "top" || side === "bottom", dir = side === "top" || side === "left" ? -1 : 1, f = 0.95 * s, tick = 0.45 * s;
  return (
    <g>
      <g className="plan-dimension">
        <path d={flat ? `M ${stops[0]} ${line} H ${stops.at(-1)}` : `M ${line} ${stops[0]} V ${stops.at(-1)}`} />
        {stops.map((v) => <path key={v} d={flat ? `M ${v - tick} ${line + tick} L ${v + tick} ${line - tick}` : `M ${line - tick} ${v + tick} L ${line + tick} ${v - tick}`} />)}
      </g>
      {stops.slice(1).map((v, i) => {
        const long = v - stops[i], text = ftIn(long), mid = (v + stops[i]) / 2, tight = long < text.length * WIDE * f + 0.4, off = line + dir * (tight ? 2 : 0.95) * s;
        return <text key={v} x={flat ? mid : off} y={flat ? off : mid} fontSize={f} className="plan-size" transform={flat ? undefined : `rotate(-90 ${off} ${mid})`}>{text}</text>;
      })}
    </g>
  );
}

function Mark({ o, rooms, Y, text, s }) {
  // Outside openings are marked outdoors. Inside ones are marked in the gap itself, so they never cover a room name.
  const h = alongX(o), out = o.isExterior !== false, r = (out ? 0.92 : 0.8) * s, low = h ? !roomAt(rooms, o.x, o.y - 0.4) : !roomAt(rooms, o.x - 0.4, o.y), move = out ? (low ? -1.7 : 1.7) * s : 0;
  const x = h ? o.x : o.x + move, y = h ? Y(o.y + move) : Y(o.y);
  return <g className="plan-mark" data-window={text[0] === "W" || undefined}>{text[0] === "W" ? <path d={`M ${x - r * 1.15} ${y} L ${x - r * 0.6} ${y - r} H ${x + r * 0.6} L ${x + r * 1.15} ${y} L ${x + r * 0.6} ${y + r} H ${x - r * 0.6} Z`} /> : <circle cx={x} cy={y} r={r} />}<text x={x} y={y} fontSize={r * 0.87}>{text}</text></g>;
}

export default function SheetPlan({ story, whole, markOf, furniture, title }) {
  const b = bounds([story]), Y = (y) => whole.y1 - y, w = whole.w, d = whole.d, s = Math.max(1, Math.max(w, d * 1.2) / 72), pad = 9.5 * s, near = 4 * s, far = 6.8 * s;
  const flip = (list) => list.map(Y).sort((a, c) => a - c), left = b.x0, right = b.x1, top = Y(b.y1), bottom = Y(b.y0);
  const sides = [["top", wallStops(story.rooms, "top"), top - near], ["bottom", wallStops(story.rooms, "bottom"), bottom + near], ["left", flip(wallStops(story.rooms, "left")), left - near], ["right", flip(wallStops(story.rooms, "right")), right + near]];
  return (
    <svg className="plan sheet-plan" viewBox={`${whole.x0 - pad} ${-pad} ${w + pad * 2} ${d + pad * 2}`} role="img" aria-label={`${title}, ${ftIn(b.w)} by ${ftIn(b.d)}. ${story.rooms.filter((r) => r.label).map((r) => `${r.label} ${ftIn(r.w)} by ${ftIn(r.h)}`).join(", ")}`}>
      <PlanBody story={story} Y={Y} labels={false} furniture={furniture} />
      {story.rooms.map((r) => <Label key={r.id} r={r} Y={Y} s={s} doors={story.doors} />)}
      {[...story.doors, ...story.windows].map((o) => <Mark key={o.id} o={o} rooms={story.rooms} Y={Y} text={markOf(o)} s={s} />)}
      {sides.map(([side, stops, line]) => stops.length > 2 && <Chain key={side} side={side} stops={stops} line={line} s={s} />)}
      <Chain side="top" stops={[left, right]} line={top - far} s={s} /><Chain side="left" stops={[top, bottom]} line={left - far} s={s} />
      <text x={(left + right) / 2} y={d + 8.2 * s} fontSize={1.1 * s} className="plan-size">Street</text>
    </svg>
  );
}
