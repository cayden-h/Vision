import { describe, expect, it } from "vitest";
import { generateHome, generateWorkshop } from "../planner/planGenerator";
import { alongX, wallPieces } from "../house/walls";
import { CATALOG, itemType } from "../house/furniture";
import { addFloor, addItem, addOpening, addRoom, checks, livingArea, moveItem, moveOpening, moveRoom, moveWall, openPlan, openingAt, overlapping, reframe, remove, ROOM_TYPES, settle, splitRoom, toDxf, turnItem } from "./planOps";

const lot = { width: 90, depth: 140 };
const home = (o = {}) => openPlan(generateHome({ sqft: 2200, beds: 3, baths: 2, stories: 1, garage: 2, lot, ...o }).stories);
const area = (s) => s.rooms.reduce((n, r) => n + r.w * r.h, 0);
const onWalls = (s) => [...s.doors, ...s.windows].every((o) => wallPieces(s.rooms).some((p) => (p.axis === "h") === alongX(o) && Math.abs(p.at - (alongX(o) ? o.y : o.x)) < 0.01 && (alongX(o) ? o.x : o.y) - o.width / 2 > p.a - 0.01 && (alongX(o) ? o.x : o.y) + o.width / 2 < p.b + 0.01));
const briefs = []; for (const stories of [1, 2]) for (const garage of [0, 2]) for (const beds of [2, 4]) for (const sqft of [2200, 3400]) briefs.push({ stories, garage, beds, sqft, baths: beds - 1 });

describe("furniture", () => {
  it("stays inside its room, never overlaps and keeps doorways clear", () => {
    briefs.forEach((b) => home(b).forEach((s) => {
      const solid = s.placed_items.filter((i) => !CATALOG[itemType(i)].flat), name = JSON.stringify(b);
      expect(solid.length, name).toBeGreaterThan(8);
      solid.forEach((a, i) => {
        expect(s.rooms.some((r) => a.x >= r.x && a.y >= r.y && a.x + a.w <= r.x + r.w + 0.01 && a.y + a.h <= r.y + r.h + 0.01), `${name} ${a.type}`).toBe(true);
        solid.slice(i + 1).forEach((c) => expect(a.x + 0.01 < c.x + c.w && c.x + 0.01 < a.x + a.w && a.y + 0.01 < c.y + c.h && c.y + 0.01 < a.y + a.h, `${name} ${a.type} on ${c.type}`).toBe(false));
        s.doors.forEach((d) => { const h = alongX(d), z = h ? { x: d.x - d.width / 2, y: d.y - 2, w: d.width, h: 4 } : { x: d.x - 2, y: d.y - d.width / 2, w: 4, h: d.width }; if (!d.isGarageDoor) expect(a.x + 0.01 < z.x + z.w && z.x + 0.01 < a.x + a.w && a.y + 0.01 < z.y + z.h && z.y + 0.01 < a.y + a.h, `${name} ${a.type} blocks a door`).toBe(false); });
      });
      s.rooms.filter((r) => r.type === "bedroom").forEach((r) => expect(solid.some((i) => i.type === "bed" && i.x > r.x && i.x < r.x + r.w && i.y > r.y && i.y < r.y + r.h), `${name} ${r.label} has a bed`).toBe(true));
    }));
  });
});

describe("editing", () => {
  it("leaves no slivers between walls that nearly line up", () => briefs.forEach((b) => home(b).forEach((s) => {
    const inside = wallPieces(s.rooms).filter((p) => p.axis === "v" && p.exterior && p.at > 0.5 && p.at < s.width - 0.5);
    expect(inside, JSON.stringify(b)).toEqual([]);
  })));
  it("moves any wall without gaps, overlaps or loose doors", () => {
    briefs.forEach((b) => home(b).forEach((s) => s.rooms.forEach((r) => ["left", "right", "top", "bottom"].forEach((side) => [-3, 3, 40].forEach((d) => {
      const next = settle(moveWall(s, r.id, side, d)), name = `${JSON.stringify(b)} ${r.label} ${side} ${d}`;
      expect(overlapping(next.rooms), name).toBe(false);
      expect(onWalls(next), name).toBe(true);
      const inside = Math.abs(area(next) - area(s)) < 0.01, box = { w: Math.max(...next.rooms.map((q) => q.x + q.w)) - Math.min(...next.rooms.map((q) => q.x)), h: Math.max(...next.rooms.map((q) => q.y + q.h)) - Math.min(...next.rooms.map((q) => q.y)) };
      if (inside) expect(box.w * box.h, name).toBeCloseTo(area(s), 1);
    })))));
  });
  it("does not change the plan it was given", () => { const s = home()[0], copy = JSON.stringify(s); moveWall(s, s.rooms[0].id, "right", 2); splitRoom(s, s.rooms[0].id); addRoom(s, "bedroom"); remove(s, { kind: "room", id: s.rooms[0].id }); expect(JSON.stringify(s)).toBe(copy); });
  it("carries furniture with a moved room", () => {
    const s = home()[0], bed = s.rooms.find((r) => r.type === "bedroom"), next = moveRoom(s, bed.id, 100, 0), moved = next.rooms.find((r) => r.id === bed.id);
    expect(moved.x - bed.x).toBeGreaterThan(90);
    expect(next.placed_items.filter((i) => i.x > 90).length).toBeGreaterThan(1);
  });
  it("adds every kind of room touching the plan", () => Object.keys(ROOM_TYPES).forEach((t) => { const s = home()[0], { story, id } = addRoom(s, t); expect(story.rooms.find((r) => r.id === id).type).toBe(t); expect(overlapping(story.rooms)).toBe(false); expect(onWalls(story), t).toBe(true); }));
  it("splits a room into two that both have doors", () => { const s = home()[0]; s.rooms.filter((r) => Math.max(r.w, r.h) >= 6).forEach((r) => { const { story } = splitRoom(s, r.id); expect(area(story)).toBeCloseTo(area(s)); expect(checks([story]).filter((c) => c.text.includes("no door")), r.label).toEqual([]); }); });
  it("places, moves and turns openings and furniture", () => {
    const s = home()[0], w = openingAt(s, "window", 5, -1); 
    const made = w ? addOpening(s, w) : { story: s, id: s.windows[0].id }, moved = moveOpening(made.story, made.id, -2, 10);
    expect(onWalls(moved)).toBe(true);
    const sofa = addItem(s, "sofa", 10, 10), item = sofa.story.placed_items.find((i) => i.id === sofa.id), turned = turnItem(item);
    expect(turned.w).toBe(item.h); expect(turnItem(turnItem(turnItem(turned)))).toMatchObject({ w: item.w, h: item.h, face: item.face });
    expect(moveItem(sofa.story, sofa.id, 1, 0).placed_items.length).toBe(s.placed_items.length + 1);
  });
  it("adds an upper floor with stairs that line up", () => { const two = addFloor(home({ sqft: 2400 })); expect(two).toHaveLength(2); const [a, b] = two.map((s) => s.rooms.find((r) => r.type === "stair")); expect(b).toMatchObject({ x: a.x, y: a.y, w: a.w, h: a.h }); expect(overlapping(two[0].rooms) || overlapping(two[1].rooms)).toBe(false); expect(livingArea(two)).toBeGreaterThan(2400); });
  it("reframes to a zero origin", () => { const s = home(), next = reframe([moveRoom(s[0], s[0].rooms[0].id, -60, -20)]); expect(Math.min(...next[0].rooms.map((r) => r.x))).toBe(0); });
  it("writes a DXF", () => { const t = toDxf(home({ stories: 2, sqft: 2600 })); expect(t).toContain("WALLS_OUTSIDE"); expect(t.endsWith("EOF")).toBe(true); });
  it("handles the workshop", () => { const s = openPlan(generateWorkshop({ sqft: 5000, officeShare: 0.25, lot }).stories); expect(s[0].placed_items.length).toBeGreaterThan(3); });
});
