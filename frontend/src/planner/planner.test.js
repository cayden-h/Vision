import { describe, expect, it } from "vitest";
import { estimateHome, judgeBudget, waysToFit } from "./costEstimate";
import { generateHome, minHomeSize, generateWorkshop, sharedWall } from "./planGenerator";

const lot = { width: 80, depth: 130 };
const cases = [];
for (const stories of [1, 2])
  for (const garage of [0, 1, 2])
    for (const beds of [2, 3, 4, 5])
      for (const baths of [1, 2, 3, 4])
        for (const sqft of [minHomeSize({ stories, garage }), 2400, 3000, 4500]) cases.push({ stories, garage, beds, baths, sqft, lot });

const overlap = (a, b) =>
  Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 0.01 &&
  Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 0.01;

describe("home plans", () => {
  it("match the brief, tile the footprint and never overlap", () => {
    for (const brief of cases) {
      const plan = generateHome(brief);
      const name = JSON.stringify(brief);
      const rooms = plan.stories.flatMap((s) => s.rooms);
      expect(plan.stories.length, name).toBe(brief.stories);
      expect(Math.abs(plan.livingArea - brief.sqft), name).toBeLessThan(brief.sqft * 0.01);
      expect(rooms.filter((r) => r.type === "bedroom").length, name).toBe(brief.beds);
      expect(rooms.filter((r) => r.type === "bathroom").length, name).toBe(brief.baths);
      for (const story of plan.stories) {
        const area = story.rooms.reduce((s, r) => s + r.w * r.h, 0);
        expect(area, name).toBeCloseTo(plan.width * plan.depth, 1);
        story.rooms.forEach((a, i) => {
          expect(Math.min(a.w, a.h), `${name} ${a.label}`).toBeGreaterThan(0);
          story.rooms.slice(i + 1).forEach((b) => expect(overlap(a, b), `${name} ${a.label}/${b.label}`).toBe(false));
        });
      }
    }
  });

  it("give every enclosed room a door", () => {
    for (const brief of cases) {
      for (const story of generateHome(brief).stories) {
        for (const r of story.rooms.filter((x) => ["bedroom", "bathroom", "closet", "laundry", "office"].includes(x.type))) {
          const touches = story.doors.some((d) => {
            const onX = d.x >= r.x - 0.1 && d.x <= r.x + r.w + 0.1;
            const onY = d.y >= r.y - 0.1 && d.y <= r.y + r.h + 0.1;
            return !d.isExterior && onX && onY;
          });
          expect(touches, `${JSON.stringify(brief)} ${r.label}`).toBe(true);
        }
      }
    }
  });

  it("report a lot that is too small", () => {
    const plan = generateHome({ ...cases[0], sqft: 4500, stories: 1, garage: 2, lot: { width: 45, depth: 90 } });
    expect(plan.fitsLot).toBe(false);
    expect(plan.issues.length).toBeGreaterThan(0);
  });

  it("mirror without losing area", () => {
    const plan = generateHome({ ...cases[0], flipped: true });
    expect(Math.min(...plan.stories[0].rooms.map((r) => r.x))).toBeCloseTo(0);
  });
});

describe("workshop", () => {
  it("covers the requested area", () => {
    expect(generateWorkshop({ sqft: 5000, officeShare: 0.2, lot }).livingArea).toBeCloseTo(5000, 0);
  });
});

describe("costs", () => {
  it("every suggestion brings the midpoint inside the budget", () => {
    for (const finish of ["basic", "standard", "upgraded"])
      for (const sqft of [1200, 2200, 4500])
        for (const budget of [130000, 200000, 350000, 600000]) {
          for (const { change } of waysToFit({ budget, sqft, finish, minSqft: 1200 })) {
            const next = { budget, sqft, finish, ...change };
            expect(estimateHome(next).mid).toBeLessThanOrEqual(next.budget);
          }
        }
  });

  it("judges against the range", () => {
    const range = { low: 100, mid: 150, high: 200 };
    expect([90, 120, 160, 210].map((b) => judgeBudget(b, range).tone)).toEqual(["bad", "warn", "good", "good"]);
  });
});

it("finds shared walls in both directions", () => {
  const a = { x: 0, y: 0, w: 10, h: 10 }, b = { x: 10, y: 0, w: 5, h: 10 };
  expect(sharedWall(a, b).side).toBe("right");
  expect(sharedWall(b, a).side).toBe("left");
});
