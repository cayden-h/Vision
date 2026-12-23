/** A small price line that opens into a full chart. */
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Segmented } from "../ui/controls";
import { ALL_INPUTS } from "./costs";
import { trend, usePrice } from "./prices";

const PAD = { l: 58, r: 20, t: 16, b: 34 };
const day = (m) => new Date(Number(m.slice(0, 4)), Number(m.slice(5)) - 1, 1), monthName = (m, month = "long") => day(m).toLocaleDateString("en-US", { month, year: "numeric" });
const signed = (v) => `${v >= 0 ? "Up" : "Down"} ${Math.abs(v).toFixed(1)}%`, money = (v) => `$${v.toFixed(2)}`;

/** Even steps for the price axis. */
function ticks(low, high) {
  const raw = (high - low) / 4, p = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 5, 10].map((n) => n * p).find((s) => s >= raw), out = [];
  for (let v = Math.floor(low / step) * step; v < high + step * 0.999; v += step) out.push(+v.toFixed(4)); return out;
}

function Chart({ market }) {
  const mine = usePrice(market.series), all = usePrice(ALL_INPUTS), same = market.series === ALL_INPUTS, [span, setSpan] = useState("all"), [compare, setCompare] = useState(false), [at, setAt] = useState(null), box = useRef(null), tip = useId(), [W, setW] = useState(760), H = W < 520 ? 250 : 340;
  useLayoutEffect(() => { const watch = new ResizeObserver(([e]) => e.contentRect.width > 100 && setW(Math.round(e.contentRect.width))); watch.observe(box.current); return () => watch.disconnect(); }, []);
  const { months, lines } = useMemo(() => {
    const other = new Map(all.list), both = compare && !same, list = mine.list.filter(([m]) => !both || other.has(m)), cut = span === "all" ? list : list.slice(-(Number(span) * 12 + 1));
    const base = (rows) => rows.map((v) => (v / rows[0]) * 100);
    return { months: cut.map((p) => p[0]), lines: [{ name: market.label, hue: "var(--accent)", v: base(cut.map((p) => p[1])) }, ...(both ? [{ name: "All home building goods", hue: "#c2570c", v: base(cut.map((p) => other.get(p[0]))) }] : [])] };
  }, [mine.list, all.list, span, compare, same, market.label]);
  useEffect(() => setAt(null), [span, months.length]);
  const flat = lines.flatMap((l) => l.v), axis = ticks(Math.min(...flat), Math.max(...flat)), y0 = axis[0], y1 = axis.at(-1), n = months.length;
  const x = (i) => PAD.l + (i / (n - 1)) * (W - PAD.l - PAD.r), y = (v) => H - PAD.b - ((v - y0) / (y1 - y0)) * (H - PAD.t - PAD.b), i = at ?? n - 1, every = Math.ceil(n / (W < 520 ? 2 : 6));
  const move = (e) => { const r = box.current.getBoundingClientRect(), p = ((e.clientX - r.left) / r.width) * W; setAt(Math.max(0, Math.min(n - 1, Math.round(((p - PAD.l) / (W - PAD.l - PAD.r)) * (n - 1))))); };
  const keys = (e) => { const to = { ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: n - 1 }[e.key]; if (to == null) return; e.preventDefault(); setAt(Math.max(0, Math.min(n - 1, to))); };
  const own = lines[0].v, high = own.indexOf(Math.max(...own)), low = own.indexOf(Math.min(...own)), year = trend(mine.list).change;
  return (
    <>
      <header className="price-head">
        <div><h2>{market.label} prices</h2><p>What $100 of these goods in {monthName(months[0])} would cost each month since</p></div>
        <button type="button" className="price-close" aria-label="Close" onClick={(e) => e.currentTarget.closest("dialog").close()}><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg></button>
      </header>
      <div className="price-tools">
        <Segmented hideLabel label="Time shown" value={span} onChange={setSpan} options={[{ value: "1", label: "1 year" }, { value: "2", label: "2 years" }, { value: "all", label: "All" }]} />
        {!same && <label className="price-compare"><input type="checkbox" checked={compare} onChange={(e) => setCompare(e.target.checked)} />Compare with all home building goods</label>}
      </div>
      <div className="price-plot" ref={box} tabIndex={0} role="group" aria-label={`${market.label} prices by month. Use the arrow keys to read each month.`} aria-describedby={tip} onPointerMove={move} onPointerDown={move} onPointerLeave={() => setAt(null)} onKeyDown={keys}>
        <svg viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
          {axis.map((v) => <g key={v}><line x1={PAD.l} x2={W - PAD.r} y1={y(v)} y2={y(v)} /><text x={PAD.l - 10} y={y(v) + 4} textAnchor="end">${+v.toFixed(1)}</text></g>)}
          {months.map((m, k) => k % every === 0 && n - 1 - k >= every * 0.9 && <text key={m} x={x(k)} y={H - 10} textAnchor={k ? "middle" : "start"}>{monthName(m, "short")}</text>)}
          <text x={W - PAD.r} y={H - 10} textAnchor="end">{monthName(months[n - 1], "short")}</text>
          <line className="price-cross" x1={x(i)} x2={x(i)} y1={PAD.t} y2={H - PAD.b} />
          {[...lines].reverse().map((l) => <path key={l.name} d={`M${l.v.map((v, k) => `${x(k).toFixed(1)} ${y(v).toFixed(1)}`).join("L")}`} style={{ stroke: l.hue }} />)}
          {lines.map((l) => <circle key={l.name} cx={x(i)} cy={y(l.v[i])} r="5" style={{ fill: l.hue }} />)}
        </svg>
        <div id={tip} className="price-tip" role="status" data-left={i > n / 2 || undefined} style={{ left: `${(x(i) / W) * 100}%` }}><small>{monthName(months[i])}</small>{lines.map((l) => <p key={l.name}><i style={{ background: l.hue }} /><strong>{money(l.v[i])}</strong>{lines.length > 1 && <span>{l.name}</span>}</p>)}</div>
      </div>
      {lines.length > 1 && <ul className="price-key">{lines.map((l) => <li key={l.name}><i style={{ background: l.hue }} />{l.name}</li>)}</ul>}
      <dl className="price-facts">
        {year != null && <div><dt>Past year</dt><dd>{signed(year)}</dd></div>}
        <div><dt>Since {monthName(months[0], "short")}</dt><dd>{signed(own[n - 1] - 100)}</dd></div>
        <div><dt>Highest</dt><dd>{monthName(months[high], "short")}</dd></div><div><dt>Lowest</dt><dd>{monthName(months[low], "short")}</dd></div>
      </dl>
      <details className="price-table"><summary>Show every month</summary><div><table><thead><tr><th scope="col">Month</th>{lines.map((l) => <th key={l.name} scope="col">{l.name}</th>)}</tr></thead><tbody>{months.map((m, k) => <tr key={m}><th scope="row">{monthName(m)}</th>{lines.map((l) => <td key={l.name}>{money(l.v[k])}</td>)}</tr>).reverse()}</tbody></table></div></details>
      <p className="note">U.S. producer prices from the Bureau of Labor Statistics, {mine.live ? "live" : "from a saved copy"}. The last few months can still be revised. These are national prices, not a quote.</p>
    </>
  );
}

export default function PriceTrend({ market, children }) {
  const dialog = useRef(null), [open, setOpen] = useState(false), points = trend(usePrice(market.series).list).points;
  const v = points.map((p) => p[1]), low = Math.min(...v), size = Math.max(...v) - low || 1, at = (x, i) => [(i / (v.length - 1)) * 116 + 2, 30 - ((x - low) / size) * 26], [ex, ey] = at(v.at(-1), v.length - 1);
  // The chart grows out of the place that was pressed.
  const show = (e) => { const b = e.currentTarget.getBoundingClientRect(), d = dialog.current; setOpen(true); d.showModal(); const r = d.getBoundingClientRect(); d.style.transformOrigin = `${b.left + b.width / 2 - r.left}px ${b.top + b.height / 2 - r.top}px`; };
  return (
    <>
      <button type="button" className="cost-box cost-market" onClick={show} aria-haspopup="dialog">
        <span>{children}</span>
        <span className="spark-wrap"><svg className="spark" viewBox="0 0 122 34" aria-hidden="true"><path d={`M${v.map((x, i) => at(x, i).map((n) => n.toFixed(1)).join(" ")).join("L")}`} /><circle cx={ex} cy={ey} r="2.5" /></svg><small>See chart</small></span>
      </button>
      {createPortal(<dialog ref={dialog} className="modal price-modal" aria-label={`${market.label} prices`} onClose={() => setOpen(false)} onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}><div>{open && <Chart market={market} />}</div></dialog>, document.body)}
    </>
  );
}
