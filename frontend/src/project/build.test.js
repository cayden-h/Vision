import { describe, expect, it } from "vitest";
import { generateHome } from "../planner/planGenerator";
import { openPlan } from "../editor/planOps";
import { estimateHome } from "../planner/costEstimate";
import { addDays, fromDay, PHASES, planSchedule, priceBuild, toDay } from "./build";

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
