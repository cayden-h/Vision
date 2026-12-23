import { describe, expect, it } from "vitest";
import { CLIENT_PROJECTS, DEMO_PROJECT } from "../data/demoProject";
import { drawnFloors, moveWall, openPlan, settle } from "../editor/planOps";
import { storiesOf } from "../project/useRecord";
import { bestSpot, lotFrame, blankPlace } from "../land/shape";
import { ftIn, markOpenings, roomList, wallStops } from "./marks";

describe("the builder’s drawings", () => {
  const plans = [DEMO_PROJECT.storyPlans, ...CLIENT_PROJECTS.map((c) => c.project.story_plans)];
  it("marks and counts every door and window once", () => plans.forEach((stories) => {
    const { floors, list, markOf } = markOpenings(stories), all = floors.flatMap((s) => [...s.doors, ...s.windows]);
    expect(list.reduce((n, g) => n + g.count, 0)).toBe(all.length);
    expect(all.every((o) => list.some((g) => g.mark === markOf(o)))).toBe(true);
    expect(new Set(list.map((g) => g.mark)).size).toBe(list.length);
  }));
  it("lists every room with its real size", () => plans.forEach((stories) => {
    const rooms = roomList(markOpenings(stories).floors);
    expect(rooms.length).toBe(stories.flatMap((s) => s.rooms).length);
    expect(rooms.reduce((n, r) => n + r.area, 0)).toBeCloseTo(stories.flatMap((s) => s.rooms).reduce((n, r) => n + r.w * r.h, 0), 3);
  }));
  it("measures each side from end to end", () => plans.forEach((stories) => stories.forEach((s) => {
    const x = s.rooms.flatMap((r) => [r.x, r.x + r.w]), stops = wallStops(s.rooms, "bottom");
    expect(stops[0]).toBeCloseTo(Math.min(...x), 1); expect(stops.at(-1)).toBeCloseTo(Math.max(...x), 1);
  })));
  it("shows the change when the client moves a wall", () => {
    const before = DEMO_PROJECT.storyPlans[0], room = before.rooms.find((r) => r.type === "living"), after = settle(moveWall(before, room.id, "left", 2));
    const saved = JSON.parse(JSON.stringify({ story_plans: [after] })), seen = roomList(markOpenings(storiesOf(saved)).floors).find((r) => r.id.endsWith(room.id));
    expect(seen.w).toBeCloseTo(after.rooms.find((r) => r.id === room.id).w, 5); expect(seen.w).not.toBeCloseTo(room.w, 1);
  });
  it("writes feet and inches", () => { expect(ftIn(12.5)).toBe("12′ 6″"); expect(ftIn(11.999)).toBe("12′ 0″"); });
});

describe("projects with nothing drawn yet", () => {
  it("count as having no plan", () => {
    expect(storiesOf({ story_plans: [], floor_plan: undefined })).toBe(null);
    expect(storiesOf({ story_plans: [{ rooms: [] }], floor_plan: { rooms: [] } })).toBe(null);
    expect(drawnFloors([], { rooms: [{ x: 0, y: 0, w: 10, h: 10 }] })).toHaveLength(1);
  });
  it("never keep the lot search running", () => { const scene = lotFrame(blankPlace(80, 130), 1); expect(bestSpot(scene.lot, [], 25)).toEqual({ x: 0, z: -25, turn: 0 }); });
  it("keep a finished plan exactly as it was saved", () => { const s = DEMO_PROJECT.storyPlans; expect(openPlan(JSON.parse(JSON.stringify(s)))).toEqual(JSON.parse(JSON.stringify(s))); });
});
