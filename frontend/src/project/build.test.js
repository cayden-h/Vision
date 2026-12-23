import { describe, expect, it } from "vitest";
import { generateHome } from "../planner/planGenerator";
import { openPlan } from "../editor/planOps";
import { estimateHome } from "../planner/costEstimate";
import { addDays, fromDay, optionCost, phaseCosts, PHASES, planSchedule, priceBuild, rainDays, toDay } from "./build";
import { linesFor, measure } from "./costs";

const stories = openPlan(generateHome({ sqft: 2200, beds: 3, baths: 2, stories: 1, garage: 2, lot: { width: 80, depth: 130 } }).stories);
describe("build cost", () => {
  it("matches the planner when nothing is upgraded, and splits it fully", () => {
    const p = priceBuild(stories, { finish: "standard" }), e = estimateHome({ sqft: p.sqft, finish: "standard" });
    expect(Math.abs(p.range.mid - e.mid)).toBeLessThanOrEqual(1000);
    expect(p.layers.reduce((n, l) => n + l.cost, 0)).toBeCloseTo(e.mid, 0);
  });
  it("rises with an upgrade by that layer’s share only", () => {
    const a = priceBuild(stories, {}), b = priceBuild(stories, { build: { framing: "engineered" } });
    expect(b.range.mid / a.range.mid).toBeCloseTo(1 + 0.15 * 0.29, 2);
  });
  it("follows the siding picked in 3D", () => { const brick = stories.map((s) => ({ ...s, finishes: { cladding: "brick" } })); expect(priceBuild(brick).layers.find((l) => l.id === "outside").choice[0]).toBe("brick"); });
});
describe("schedule", () => {
  it("runs phases back to back and tracks progress", () => {
    const s = planSchedule({ start: "2026-10-05", weeks: { permits: 6 }, done: 2 }, new Date(2026, 11, 22));
    expect(s.phases[0].weeks).toBe(6); s.phases.slice(1).forEach((p, i) => expect(+p.from).toBe(+s.phases[i].to));
    expect(s.phases.map((p) => p.state).slice(0, 4)).toEqual(["done", "done", "active", "next"]);
    expect(planSchedule({ done: PHASES.length }).percent).toBe(100);
  });
  it("keeps the day across daylight saving", () => expect(toDay(addDays(fromDay("2027-03-10"), 7))).toBe("2027-03-17"));
});
describe("cost detail", () => {
  const p = priceBuild(stories, {});
  it("splits every layer into lines that add up", () => p.layers.forEach((l) => expect(linesFor(l).reduce((n, x) => n + x.cost, 0)).toBeCloseTo(l.cost, 4)));
  it("puts every dollar in one phase", () => expect(Object.values(phaseCosts(p)).reduce((a, b) => a + b, 0)).toBeCloseTo(p.layers.reduce((n, l) => n + l.cost, 0), 4));
  it("shows the true change for another material", () => { const i = p.layers.findIndex((l) => l.id === "framing"), o = p.layers[i].options.find((x) => x[0] === "engineered"), next = priceBuild(stories, { build: { framing: "engineered" } }); expect(next.layers[i].cost - p.layers[i].cost).toBeCloseTo(optionCost(p, i, o), 4); });
  it("measures the plan", () => { const m = measure(stories); expect(m.slab).toBeGreaterThan(m.living); expect(m.roof).toBeGreaterThan(m.slab); expect(m.windows).toBeGreaterThan(3); expect(m.concrete).toBeGreaterThan(20); expect(m.concrete).toBeLessThan(80); });
  it("counts rain by month", () => { expect(rainDays(fromDay("2027-05-01"), fromDay("2027-06-01"))).toBe(11); expect(rainDays(fromDay("2027-12-01"), fromDay("2028-01-01"))).toBe(4); });
});
