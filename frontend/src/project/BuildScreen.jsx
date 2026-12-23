import { Suspense, lazy, useDeferredValue, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Slider, Segmented, dollars, number } from "../ui/controls";
import { FINISHES, judgeBudget } from "../planner/costEstimate";
import { useSavedPlan } from "../editor/useSavedPlan";
import { finishesFor, withCladding } from "../house/finishes";
import { LAYERS, priceBuild } from "./build";
import "./project.css";

const HouseScene = lazy(() => import("../house/HouseScene"));
export const NoPlan = () => { const go = useNavigate(); return <div className="empty"><h2>No floor plan yet</h2><p>Start from a budget, then come back here.</p><button type="button" className="primary" onClick={() => go("/plan")}>New plan</button></div>; };

/** The home one layer at a time, with the material and cost of each. */
export default function BuildScreen() {
  const { stories, save, params, saveParams } = useSavedPlan(), [at, setAt] = useState(LAYERS.length - 1);
  const model = useDeferredValue(useMemo(() => ({ stories }), [stories]));
  if (!stories) return <NoPlan />;
  const price = priceBuild(stories, params), layer = LAYERS[at], priced = price.layers, budget = params.budget?.max || 0, verdict = judgeBudget(budget, price.range);
  const choose = (id) => {
    if (layer.finish) { const now = finishesFor(stories[0]), change = layer.finish === "cladding" ? withCladding(now.cladding, id) : { [layer.finish]: id }; save(stories.map((s) => ({ ...s, finishes: { ...(s.finishes || {}), ...change } }))); }
    else saveParams({ build: { ...(params.build || {}), [layer.id]: id } });
  };
  return (
    <div className="build">
      <div className="build-view">
        <Suspense fallback={null}><HouseScene plan={model} stage={layer.stage} label={`The home at the ${layer.label.toLowerCase()} step`} /></Suspense>
        <div className="build-scrub"><Slider label={layer.label} value={at} min={0} max={LAYERS.length - 1} step={1} format={(v) => `${v + 1} of ${LAYERS.length}`} onChange={setAt} /></div>
      </div>
      <aside className="build-side" aria-label="Layers and cost">
        <section>
          <p className="note">{number(price.sqft)} sq ft, building only</p>
          <p className="ed-price" aria-live="polite">{dollars(price.range.low)} <span>to</span> {dollars(price.range.high)}</p>
          {budget > 0 && !price.commercial && <p className="verdict" data-tone={verdict.tone}>{verdict.label}</p>}
          {!price.commercial && <Segmented label="Finish level" value={params.finish || "standard"} onChange={(finish) => saveParams({ finish })} options={Object.entries(FINISHES).map(([value, f]) => ({ value, label: f.label }))} />}
        </section>
        <ol className="layers">
          {LAYERS.map((l, i) => {
            const on = i === at, row = priced?.[i];
            return (
              <li key={l.id} data-on={on || undefined}>
                <button type="button" aria-expanded={on} onClick={() => setAt(i)}><span>{l.label}</span><span className="layer-cost">{row ? dollars(Math.round(row.cost / 500) * 500) : ""}</span></button>
                <div className="layer-more" inert={on ? undefined : ""}><div>
                  <p className="note">{l.about}</p>
                  {l.options && <div className="chips" role="group" aria-label={`${l.label} material`}>{l.options.map(([id, label]) => <button key={id} type="button" aria-pressed={(row?.choice?.[0] ?? l.options[0][0]) === id} onClick={() => choose(id)}>{label}</button>)}</div>}
                </div></div>
              </li>
            );
          })}
        </ol>
        <p className="note build-source">{price.commercial ? "Small commercial permits don’t record cost by layer, so only the total is shown." : "Layer amounts split the middle of the range using a 2024 national builder survey (NAHB). Extra cost for each material is our early assumption."}</p>
      </aside>
    </div>
  );
}
