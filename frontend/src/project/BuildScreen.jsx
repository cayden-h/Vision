import { Suspense, lazy, useDeferredValue, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Slider, Segmented, dollars, number } from "../ui/controls";
import { FINISHES, judgeBudget } from "../planner/costEstimate";
import { useSavedPlan } from "../editor/useSavedPlan";
import { finishesFor, withCladding } from "../house/finishes";
import { LAYERS, optionCost, priceBuild } from "./build";
import { ALL_INPUTS, MARGIN, PARTS, PAY, amountsFor, linesFor, marketFor, measure, partOf } from "./costs";
import PriceTrend from "./PriceChart";
import { SAVED_ON, trend, usePrice } from "./prices";
import NoPlan from "./NoPlan";
import "./project.css";

const HouseScene = lazy(() => import("../house/HouseScene"));
const near = (v, step = 100) => dollars(Math.round(v / step) * step), unitPrice = (v) => `$${v < 100 ? v.toFixed(2) : number(Math.round(v))}`;
const change = (v) => `${v >= 0 ? "Up" : "Down"} ${Math.abs(v).toFixed(1)}%`;

function Market({ market }) {
  const { list } = usePrice(market.series), t = trend(list);
  return <PriceTrend market={market}><strong>{market.label} prices</strong><span>{t.change == null ? "" : `${change(t.change)} in a year`}</span><small>U.S. producer prices, {t.month}</small></PriceTrend>;
}

function Detail({ layer, measured }) {
  const lines = linesFor(layer), amounts = amountsFor(layer.id, measured), market = marketFor(layer.id, layer.choice?.[0]), pay = PAY[layer.id];
  return (
    <>
      {lines.length > 1 && <dl className="cost-lines">{lines.map((l) => <div key={l.label}><dt>{l.label}</dt><dd>{near(l.cost)}</dd></div>)}</dl>}
      {amounts.length > 0 && <div className="cost-box"><h3>Measured from your plan</h3><dl className="cost-lines">{amounts.map(([label, v, unit], i) => <div key={label}><dt>{label}</dt><dd>{number(Math.round(v))} {unit}{i === 0 && <small>{unitPrice(layer.cost / v)} per {unit}</small>}</dd></div>)}</dl></div>}
      {market && <Market market={market} />}
      {pay && <p className="note">Average pay in San Antonio: {pay.reduce((out, v, i) => (i % 2 ? out : [...out, `${v.toLowerCase()} $${pay[i + 1].toFixed(2)}`]), []).join(", ")} an hour. Contractors charge more than this to cover insurance, taxes and tools.</p>}
    </>
  );
}

/** The home one layer at a time, with the material and cost of each. */
export default function BuildScreen() {
  const { stories, save, params, saveParams } = useSavedPlan(), [at, setAt] = useState(LAYERS.length - 1), inputs = usePrice(ALL_INPUTS);
  const model = useDeferredValue(useMemo(() => ({ stories }), [stories])), measured = useMemo(() => stories && measure(stories), [stories]);
  if (!stories) return <NoPlan />;
  const price = priceBuild(stories, params), layer = LAYERS[at], priced = price.layers, budget = params.budget?.max || 0, verdict = judgeBudget(budget, price.range), all = trend(inputs.list);
  const choose = (l, id) => {
    if (l.finish) { const now = finishesFor(stories[0]), next = l.finish === "cladding" ? withCladding(now.cladding, id) : { [l.finish]: id }; save(stories.map((s) => ({ ...s, finishes: { ...(s.finishes || {}), ...next } }))); }
    else saveParams({ build: { ...(params.build || {}), [l.id]: id } });
  };
  return (
    <div className="build">
      <div className="build-view">
        <Suspense fallback={null}><HouseScene plan={model} stage={layer.stage} label={`The home at the ${layer.label.toLowerCase()} step`} /></Suspense>
        <div className="build-scrub"><Slider label={layer.label} value={at} min={0} max={LAYERS.length - 1} step={1} format={(v) => (priced ? near(priced[v].cost, 500) : `${v + 1} of ${LAYERS.length}`)} onChange={setAt} /></div>
      </div>
      <aside className="build-side" aria-label="Layers and cost">
        <section>
          <p className="note">{number(price.sqft)} sq ft, building only</p>
          <p className="ed-price" aria-live="polite">{dollars(price.range.low)} <span>to</span> {dollars(price.range.high)}</p>
          {budget > 0 && !price.commercial && <p className="verdict" data-tone={verdict.tone}>{verdict.label}</p>}
          {!price.commercial && <Segmented label="Finish level" value={params.finish || "standard"} onChange={(finish) => saveParams({ finish })} options={Object.entries(FINISHES).map(([value, f]) => ({ value, label: f.label }))} />}
        </section>
        {priced && <section className="cost-parts">
          <h2>Where {dollars(price.range.mid)} goes</h2>
          <div className="cost-bar">{priced.map((l, i) => <button key={l.id} type="button" tabIndex={-1} aria-hidden="true" title={l.label} data-on={i === at || undefined} style={{ flexGrow: l.cost, "--hue": PARTS[partOf[l.id]].hue }} onClick={() => setAt(i)} />)}</div>
          <dl className="cost-lines">{Object.entries(PARTS).map(([id, p]) => <div key={id}><dt><i style={{ "--hue": p.hue }} />{p.label}</dt><dd>{near(priced.filter((l) => partOf[l.id] === id).reduce((n, l) => n + l.cost, 0), 500)}</dd></div>)}</dl>
          <PriceTrend market={{ series: ALL_INPUTS, label: "Home building" }}><strong>All building prices</strong><span>{all.change == null ? "" : `${change(all.change)} in a year`}</span><small>U.S. producer prices, {all.month}</small></PriceTrend>
          <p className="note">That is {unitPrice(price.range.mid / price.sqft)} per square foot. Your builder’s overhead is about {near(price.range.mid * MARGIN.overhead, 500)} of it and profit about {near(price.range.mid * MARGIN.profit, 500)}.</p>
        </section>}
        <ol className="layers">
          {LAYERS.map((l, i) => {
            const on = i === at, row = priced?.[i];
            return (
              <li key={l.id} data-on={on || undefined}>
                <button type="button" aria-expanded={on} onClick={() => setAt(i)}><i style={{ "--hue": PARTS[partOf[l.id]].hue }} /><span>{l.label}</span><span className="layer-cost">{row ? near(row.cost, 500) : ""}</span></button>
                <div className="layer-more" inert={on ? undefined : ""}><div>
                  <p className="note">{l.about}</p>
                  {l.options && <div className="cost-options" role="group" aria-label={`${l.label} material`}>{l.options.map((o) => { const extra = row ? Math.round(optionCost(price, i, o) / 100) * 100 : 0; return <button key={o[0]} type="button" aria-pressed={(row?.choice?.[0] ?? l.options[0][0]) === o[0]} onClick={() => choose(l, o[0])}><span>{o[1]}</span>{row && extra !== 0 && <small>{extra > 0 ? "+" : "−"}{dollars(Math.abs(extra))}</small>}</button>; })}</div>}
                  {row && on && <Detail layer={row} measured={measured} />}
                </div></div>
              </li>
            );
          })}
        </ol>
        {price.commercial ? <p className="note build-source">Small commercial permits don’t record cost by layer, so only the total is shown.</p> : <details className="lot-sources"><summary>Where these numbers come from</summary>
          <p>The total uses contract prices per square foot for homes finished in 2025 in Texas and nearby states, from the U.S. Census Survey of Construction.</p>
          <p>The split between layers and line items follows a 2024 national survey of builders by the National Association of Home Builders. Your builder’s split will differ.</p>
          <p>Material prices are {inputs.live ? "live" : `a copy saved on ${SAVED_ON}`} from the Bureau of Labor Statistics. They show direction only and don’t change the total. All goods used to build homes: {change(all.change).toLowerCase()} in a year. Pay is from the same bureau, May 2025.</p>
          <p>Concrete, roof and wall amounts are measured from your plan, with a 4 inch slab and typical footings. The extra cost for each material is our own early assumption, so check it with a builder.</p>
        </details>}
      </aside>
    </div>
  );
}
