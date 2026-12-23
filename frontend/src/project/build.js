/**
 * How a home goes together: the layers, what each one costs, and how long it takes.
 *
 * Cost shares: NAHB, Cost of Constructing a Home 2024 (national builder survey, January 2025, Table 1).
 * Option factors and phase lengths are our own assumptions. They still need checking with local builders.
 */
import { estimateCommercial, estimateHome } from "../planner/costEstimate";
import { finishesFor } from "../house/finishes";
import { livingArea } from "../editor/planOps";

const DAY = 86400000;

export const LAYERS = [
  { id: "site", stage: "lot", label: "Permits and site", share: 7.6, about: "Permit, impact and utility fees, plans and engineering." },
  { id: "foundation", stage: "foundation", label: "Foundation", share: 10.5, about: "Digging, footings and the slab the home sits on.", options: [["slab", "Concrete slab", 1], ["pier", "Pier and beam", 1.18]] },
  { id: "framing", stage: "framing", label: "Frame", share: 15, about: "The studs, headers and roof trusses that hold everything up.", options: [["wood", "Wood", 1], ["engineered", "Engineered wood", 1.29], ["steel", "Steel studs", 1.17], ["block", "Concrete block", 1.08]] },
  { id: "sheathing", stage: "sheathing", label: "Sheathing", share: 1.5, about: "Panels that stiffen the frame and close it in.", options: [["osb", "OSB panels", 1], ["zip", "Sealed panels", 1.56], ["sip", "Insulated panels", 2.44]] },
  { id: "roof", stage: "sheathing", label: "Roof", share: 3.9, about: "What keeps the rain out.", finish: "roofing", options: [["shingle", "Shingles", 1], ["metal", "Metal", 1.57], ["clay", "Clay tile", 1.9]] },
  { id: "systems", stage: "framing", label: "Plumbing, power and air", share: 19.2, about: "Pipes, wiring and ducts that run inside the walls." },
  { id: "insulation", stage: "insulation", label: "Insulation", share: 1.6, about: "Slows heat through the outside walls.", options: [["batt", "Fiberglass", 1], ["open", "Open-cell foam", 1.83], ["closed", "Closed-cell foam", 2.83]] },
  { id: "drywall", stage: "drywall", label: "Drywall", share: 3.3, about: "The smooth inside face of the walls and ceilings.", options: [["standard", "Standard", 1], ["moisture", "Moisture-resistant", 1.14], ["quiet", "Sound-reducing", 1.36]] },
  { id: "outside", stage: "cladding", label: "Outside walls and windows", share: 9.5, about: "Siding, windows, doors and trim.", finish: "cladding", options: [["siding", "Lap siding", 1], ["batten", "Board and batten", 1], ["stucco", "Stucco", 1.05], ["brick", "Brick", 1.35]] },
  { id: "inside", stage: "finished", label: "Inside finishes", share: 19.2, about: "Cabinets, floors, paint, doors, lights, fixtures and appliances." },
  { id: "yard", stage: "finished", label: "Drive, yard and cleanup", share: 8.6, about: "Driveway, planting, porch, final cleaning and other costs." },
];
const TOTAL = LAYERS.reduce((n, l) => n + l.share, 0);

/** The option chosen for a layer. Siding and roofing come from the 3D finishes, so both screens always agree. */
export function choiceFor(layer, stories, params) {
  if (!layer.options) return null;
  const id = layer.finish ? finishesFor(stories[0])[layer.finish] : params?.build?.[layer.id];
  return layer.options.find((o) => o[0] === id) || layer.options[0];
}

/** Low, middle and high cost for a plan with its chosen options, and the same split by layer. */
export function priceBuild(stories, params = {}) {
  const sqft = livingArea(stories), commercial = !!params.commercial;
  const base = commercial ? estimateCommercial({ sqft }) : estimateHome({ sqft, finish: params.finish || "standard" });
  const weights = LAYERS.map((l) => (l.share / TOTAL) * (commercial ? 1 : choiceFor(l, stories, params)?.[2] ?? 1));
  const factor = weights.reduce((a, b) => a + b, 0), scale = (v) => Math.round((v * factor) / 1000) * 1000;
  const range = { low: scale(base.low), mid: scale(base.mid), high: scale(base.high) };
  return { sqft, commercial, range, layers: commercial ? null : LAYERS.map((l, i) => ({ ...l, cost: base.mid * weights[i], choice: choiceFor(l, stories, params) })) };
}

export const PHASES = [
  { id: "permits", label: "Permits and site prep", weeks: 4, stage: "lot" }, { id: "dig", label: "Digging and grading", weeks: 2, stage: "lot" },
  { id: "foundation", label: "Foundation", weeks: 4, stage: "foundation" }, { id: "frame", label: "Frame and roof trusses", weeks: 5, stage: "framing" },
  { id: "roof", label: "Sheathing and roof", weeks: 3, stage: "sheathing" }, { id: "systems", label: "Plumbing, power and air", weeks: 4, stage: "sheathing" },
  { id: "insulation", label: "Insulation", weeks: 1, stage: "insulation" }, { id: "drywall", label: "Drywall", weeks: 3, stage: "drywall" },
  { id: "outside", label: "Siding and trim outside", weeks: 3, stage: "cladding" }, { id: "carpentry", label: "Cabinets and doors", weeks: 3, stage: "cladding" },
  { id: "paint", label: "Paint and floors", weeks: 3, stage: "finished" }, { id: "fixtures", label: "Fixtures and appliances", weeks: 2, stage: "finished" },
  { id: "final", label: "Final inspection and fixes", weeks: 1, stage: "finished" },
];
/** Local dates, so a start date never shifts by a day across time zones. */
export const toDay = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
export const fromDay = (text) => { const [y, m, d] = text.split("-").map(Number); return new Date(y, m - 1, d); };
export const addDays = (date, n) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + n);
export const showDate = (date, year) => date.toLocaleDateString("en-US", { month: "short", day: "numeric", ...(year ? { year: "numeric" } : {}) });

/** `saved` is { start, weeks: { phaseId: n }, done }. `done` counts finished phases, in order. */
export function planSchedule(saved, now = new Date()) {
  const start = saved?.start ? fromDay(saved.start) : addDays(now, 60), done = saved?.done || 0;
  let at = start;
  const phases = PHASES.map((p, i) => { const weeks = saved?.weeks?.[p.id] || p.weeks, from = at, to = addDays(at, weeks * 7); at = to; return { ...p, weeks, from, to, state: i < done ? "done" : i === done && now >= start ? "active" : "next" }; });
  const total = phases.reduce((n, p) => n + p.weeks, 0), finished = phases.slice(0, done).reduce((n, p) => n + p.weeks, 0);
  return { start, end: at, phases, total, done, percent: Math.round((finished / total) * 100), week: Math.floor((now - start) / DAY / 7) };
}
