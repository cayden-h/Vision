import { Suspense, lazy, useDeferredValue, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  COMMERCIAL_PSF, FINISHES, HOME_PSF, HOME_SIZE,
  estimateCommercial, estimateHome, judgeBudget, judgeWideRange, waysToFit,
} from "./costEstimate";
import { SETBACKS, generateHome, generateWorkshop, minHomeSize } from "./planGenerator";
import PlanDrawing from "./PlanDrawing";
import { Segmented, Slider, Stepper, dollars, number } from "../ui/controls";
import { openPlan } from "../editor/planOps";
import StylePicker from "../house/StylePicker";
import { useProject } from "../hooks/useProjectStore";
import { projectsApi } from "../services/api";
import "./planner.css";

const HouseScene = lazy(() => import("../house/HouseScene"));


const HOME = {
  budget: 300000, lot: { width: 80, depth: 130 },
  sqft: 2200, beds: 3, baths: 2, stories: 1, garage: 2, finish: "standard", style: "Ranch",
};
const COMMERCIAL = {
  budget: 750000, lot: { width: 130, depth: 160 }, sqft: 5000, officeShare: 0.25,
};

function LotFields({ lot, onChange, max }) {
  return (
    <>
      <Slider label="Lot width" value={lot.width} min={40} max={max.width} step={5} format={(v) => `${v} ft`} onChange={(width) => onChange({ ...lot, width })} />
      <Slider label="Lot depth" value={lot.depth} min={80} max={max.depth} step={5} format={(v) => `${v} ft`} onChange={(depth) => onChange({ ...lot, depth })} />
    </>
  );
}

function HomeControls({ brief, set }) {
  const minSqft = minHomeSize(brief);
  // Two-story plans have a larger minimum, so keep the size valid when it changes.
  const setShape = (change) => {
    const next = { ...brief, ...change };
    set({ ...change, sqft: Math.max(next.sqft, minHomeSize(next)) });
  };
  return (
    <>
      <Slider label="Budget" value={brief.budget} min={150000} max={900000} step={5000} format={dollars} onChange={(budget) => set({ budget })} note="For the building only, without land" />
      <Slider
        label="Home size" value={brief.sqft} min={minSqft} max={HOME_SIZE.max} step={HOME_SIZE.step}
        format={(v) => `${number(v)} sq ft`} onChange={(sqft) => set({ sqft })}
        note={brief.stories === 2 ? `Two-story plans start at ${number(minSqft)} sq ft` : null}
      />
      <div className="pair">
        <Stepper label="Beds" value={brief.beds} min={2} max={5} onChange={(beds) => set({ beds })} />
        <Stepper label="Baths" value={brief.baths} min={1} max={4} onChange={(baths) => set({ baths })} />
      </div>
      <Segmented label="Finishes" value={brief.finish} onChange={(finish) => set({ finish })} options={Object.entries(FINISHES).map(([value, f]) => ({ value, label: f.label }))} />
      <StylePicker value={brief.style} onChange={(style) => set({ style })} />
      <Segmented label="Stories" value={brief.stories} onChange={(stories) => setShape({ stories })} options={[{ value: 1, label: "One" }, { value: 2, label: "Two" }]} />
      <Segmented label="Garage" value={brief.garage} onChange={(garage) => setShape({ garage })} options={[{ value: 0, label: "None" }, { value: 1, label: "1 car" }, { value: 2, label: "2 cars" }]} />
      <hr />
      <LotFields lot={brief.lot} max={{ width: 150, depth: 250 }} onChange={(lot) => set({ lot })} />
    </>
  );
}

function CommercialControls({ brief, set }) {
  return (
    <>
      <Slider label="Budget" value={brief.budget} min={100000} max={3000000} step={25000} format={dollars} onChange={(budget) => set({ budget })} note="For the building only, without land" />
      <Slider label="Building size" value={brief.sqft} min={2000} max={10000} step={250} format={(v) => `${number(v)} sq ft`} onChange={(sqft) => set({ sqft })} />
      <Slider label="Office share" value={brief.officeShare} min={0.2} max={0.5} step={0.05} format={(v) => `${Math.round(v * 100)}%`} onChange={(officeShare) => set({ officeShare })} />
      <hr />
      <LotFields lot={brief.lot} max={{ width: 250, depth: 300 }} onChange={(lot) => set({ lot })} />
    </>
  );
}

// ── Answer ───────────────────────────────────────────────────────────────────

function RangeBar({ range, budget, tone }) {
  const max = Math.max(range.high, budget) * 1.12;
  const at = (v) => `${(v / max) * 100}%`;
  return (
    <div className="range" data-tone={tone} aria-hidden="true">
      <div className="range-track">
        <span className="range-fill" style={{ left: at(range.low), width: at(range.high - range.low) }} />
        <span className="range-budget" style={{ transform: `translateX(${(budget / max) * 100}cqw)` }}><i /></span>
      </div>
      <p><span>$0</span><span className="range-key">Your budget</span></p>
    </div>
  );
}

function Answer({ commercial, brief, range, plan, set }) {
  const verdict = commercial ? judgeWideRange(brief.budget, range) : judgeBudget(brief.budget, range);
  const fixes = commercial ? [] : waysToFit({ ...brief, minSqft: minHomeSize(brief) });
  return (
    <section className="answer" aria-label="Estimate">
      <div>
        <p className="verdict" data-tone={verdict.tone}>{verdict.label}</p>
        <h1 aria-live="polite">{dollars(range.low)} <span>to</span> {dollars(range.high)}</h1>
        <p className="note">
          {commercial
            ? "The middle half of small San Antonio building permits. They don’t record the building type, so the range is wide."
            : "Early estimate for the building, from Census data. Land is not included."}
        </p>
      </div>
      <div className="answer-side">
        <RangeBar range={range} budget={brief.budget} tone={verdict.tone} />
        {fixes.length > 0 && (
          <div className="fixes">
            <span>To fit</span>
            {fixes.map((f) => <button key={f.id} type="button" onClick={() => set(f.change)}>{f.label}</button>)}
          </div>
        )}
      </div>
      {(!plan.fitsLot || plan.tight) && (
        <p className="alert" role="status">
          {!plan.fitsLot ? `This plan ${plan.issues.join(" and ")}.` : "Some bedrooms are under 9 ft wide. Add space or use fewer bedrooms."}
        </p>
      )}
    </section>
  );
}

function Sources({ dialogRef }) {
  return (
    <dialog ref={dialogRef} className="sources" aria-labelledby="sources-title" onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}>
      <div>
        <h2 id="sources-title">How we estimate</h2>
        <h3>Homes</h3>
        <p>
          Contract prices for contractor-built homes finished in 2025 in Texas, Oklahoma, Arkansas and Louisiana. The middle
          half cost ${Math.round(HOME_PSF.q1)} to ${Math.round(HOME_PSF.q3)} per sq ft, with a median of ${Math.round(HOME_PSF.median)}.
          We computed this from the Census Survey of Construction. Your finish level picks part of that range, which is our own assumption.
        </p>
        <h3>Commercial</h3>
        <p>
          Values declared on 155 San Antonio permits for new buildings of 1,000 to 10,000 sq ft since January 2025. The middle
          half fell between ${COMMERCIAL_PSF.q1} and ${COMMERCIAL_PSF.q3} per sq ft. Applicants declare these values, so they are not final costs.
        </p>
        <h3>What this is not</h3>
        <p>
          These numbers have not been tested against real San Antonio jobs. Plans are concepts, not construction drawings. Lot checks
          assume setbacks of {SETBACKS.front} ft in front and {SETBACKS.side} ft at the sides and rear, so check your zoning.
        </p>
        <button type="button" className="primary" onClick={() => dialogRef.current.close()}>Done</button>
      </div>
    </dialog>
  );
}

// ── Screen ───────────────────────────────────────────────────────────────────

export default function Planner() {
  const [mode, setMode] = useState("home");
  const [home, setHome] = useState(HOME);
  const [commercial, setCommercial] = useState(COMMERCIAL);
  const [flipped, setFlipped] = useState(false);
  const [floor, setFloor] = useState(0);
  const [showRoof, setShowRoof] = useState(true);
  const [saving, setSaving] = useState(false);
  const sources = useRef(null);
  const navigate = useNavigate();
  const project = useProject(), { state } = useLocation();
  // Sent here from a project that has no plan yet, so the plan goes into that project.
  const finish = !!state?.finish && state.finish === project.projectId;

  const isCommercial = mode === "commercial";
  const brief = isCommercial ? commercial : home;
  const set = (change) => (isCommercial ? setCommercial : setHome)((b) => ({ ...b, ...change }));

  const plan = useMemo(
    () => (isCommercial ? generateWorkshop({ ...commercial, flipped }) : generateHome({ ...home, flipped })),
    [isCommercial, commercial, home, flipped],
  );
  const range = isCommercial ? estimateCommercial(brief) : estimateHome(brief);
  const stories = useMemo(() => openPlan(plan.stories, { style: isCommercial ? "Workshop" : home.style }), [plan, isCommercial, home.style]);
  // The model rebuilds just after the numbers, so sliders stay quick.
  const model = useDeferredValue(useMemo(() => ({ stories }), [stories]));
  const lot = { ...brief.lot, front: SETBACKS.front, fits: plan.fitsLot };

  const start = async () => {
    setSaving(true);
    const name = finish ? project.projectName : isCommercial ? "New workshop" : `${brief.beds}-bedroom home`;
    const params = { ...brief, targetSF: brief.sqft, bedrooms: brief.beds, bathrooms: brief.baths, stories: stories.length, budget: { min: brief.budget, max: brief.budget }, commercial: isCommercial };
    const plans = { name, floor_plan: stories[0], story_plans: stories, generate_params: params, plan_saved_at: new Date().toISOString() };
    const saved = await (finish ? projectsApi.update(project.projectId, plans) : projectsApi.create(plans));
    project.resetProject();
    project.setProjectName(name); project.setProjectId(saved.id); project.setGenerateParams(params); project.setStoryPlans(stories);
    navigate((finish && state.back) || "/develop");
  };
  const activeFloor = Math.min(floor, plan.stories.length - 1);

  return (
    <div className="planner">
      <header>
        <strong>{finish ? project.projectName : "New plan"}</strong>
        <Segmented hideLabel label="Building type" value={mode} onChange={setMode} options={[{ value: "home", label: "Home" }, { value: "commercial", label: "Commercial" }]} />
        <button type="button" className="link" onClick={() => sources.current.showModal()}>How we estimate</button>
        <button type="button" className="primary" disabled={saving} onClick={start}>{finish ? "Use this plan" : "Edit this plan"}</button>
      </header>

      <aside aria-label="Your project">
        {isCommercial ? <CommercialControls brief={brief} set={set} /> : <HomeControls brief={brief} set={set} />}
        <button type="button" className="link phone-only" onClick={() => sources.current.showModal()}>How we estimate</button>
      </aside>

      <main>
        <Answer commercial={isCommercial} brief={brief} range={range} plan={plan} set={set} />
        <section className="views">
          <figure>
            <figcaption>
              <span>Floor plan</span>
              <span className="tools">
                {plan.stories.length > 1 && (
                  <Segmented hideLabel label="Floor" value={activeFloor} onChange={setFloor} options={[{ value: 0, label: "Floor 1" }, { value: 1, label: "Floor 2" }]} />
                )}
                <button type="button" className="quiet" onClick={() => setFlipped((f) => !f)}>Flip plan</button>
              </span>
            </figcaption>
            <div className="canvas"><PlanDrawing story={stories[activeFloor]} title="Floor plan" /></div>
          </figure>
          <figure>
            <figcaption>
              <span>3D model</span>
              <button type="button" className="quiet" aria-pressed={!showRoof} onClick={() => setShowRoof((r) => !r)}>
                {showRoof ? "Look inside" : "Show roof"}
              </button>
            </figcaption>
            <div className="canvas">
              <Suspense fallback={null}><HouseScene plan={model} lot={lot} roof={showRoof} view={showRoof ? "front" : "above"} detail={false} label="3D model on its lot. Drag to turn it." /></Suspense>
            </div>
          </figure>
        </section>
      </main>
      <Sources dialogRef={sources} />
    </div>
  );
}
