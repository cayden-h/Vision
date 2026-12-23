/** The sample home people see first: about 2,200 sq ft, 3 bedrooms, 2 baths, 2-car garage. */
import { generateHome, generateWorkshop } from "../planner/planGenerator";
import { openPlan } from "../editor/planOps";

const lot = { width: 80, depth: 130 };
const storyPlans = openPlan(generateHome({ sqft: 2200, beds: 3, baths: 2, stories: 1, garage: 2, lot }).stories, { style: "Craftsman" });

// ── What the client asked for ────────────────────────────────────────────────
const generateParams = {
  sqft: 2200, beds: 3, baths: 2, garage: 2, finish: "standard", lot, style: "Craftsman",
  targetSF: 2200, bedrooms: 3, bathrooms: 2, stories: 1, budget: { min: 300000, max: 330000 },
};

// ── Assembled demo project ───────────────────────────────────────────────────
export const DEMO_PROJECT = {
  projectName: "Lakewood Home",
  floorPlan: storyPlans[0],
  storyPlans,
  generateParams,
};

// ── Sample clients for the Builder side ──────────────────────────────────────
const day = (offset) => { const d = new Date(); d.setDate(d.getDate() + offset); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const clientProject = (name, address, stories, params, schedule = null) => ({ name, floor_plan: stories[0], story_plans: stories, generate_params: { ...params, stories: stories.length }, location: { address }, schedule });
const familyLot = { width: 90, depth: 140 }, shopLot = { width: 130, depth: 160 };

export const CLIENT_PROJECTS = [
  {
    status: "pending",
    project: clientProject("Two-story family home", "Sample address, San Antonio, TX",
      openPlan(generateHome({ sqft: 2700, beds: 4, baths: 3, stories: 2, garage: 2, lot: familyLot, flipped: true }).stories, { style: "Colonial" }),
      { sqft: 2700, beds: 4, baths: 3, garage: 2, finish: "standard", lot: familyLot, budget: { min: 420000, max: 420000 } }),
  },
  {
    status: "approved",
    messages: [["builder", "Hi, this is Quillstone Homes. We accepted your workshop. What would you like to talk through first?"], ["homeowner", "Thanks. Can both overhead doors be 12 feet tall?"], ["builder", "Yes, the plan already has them at 12 feet. Framing is next."]],
    project: clientProject("Contractor workshop", "Sample address, San Antonio, TX",
      openPlan(generateWorkshop({ sqft: 5000, officeShare: 0.25, lot: shopLot }).stories, { style: "Workshop" }),
      { sqft: 5000, lot: shopLot, commercial: true, budget: { min: 750000, max: 750000 } }, { start: day(-77), weeks: {}, done: 3 }),
  },
];

export const SAMPLE_REVIEWS = [
  { id: "r1", client: "Sample client A", rating: 5, date: "Mar 2026", text: "They paid close attention during framing and kept us updated every week.", reply: null },
  { id: "r2", client: "Sample client B", rating: 4, date: "Feb 2026", text: "Permits took longer than we hoped, but once work started it moved fast.", reply: "Thank you. We now start permits earlier so clients wait less." },
  { id: "r3", client: "Sample client C", rating: 5, date: "Jan 2026", text: "Walking through the 3D home before they broke ground made every choice easier.", reply: null },
];
