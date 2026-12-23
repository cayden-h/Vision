import { describe, expect, it } from "vitest";
import { findRoute, tourStops } from "./route";

const rooms = [{ type: "living", x: 0, y: 0, w: 10, h: 10 }, { type: "bedroom", x: 10, y: 0, w: 10, h: 10 }, { type: "closet", x: 0, y: 10, w: 20, h: 4 }];
const wall = (y, h) => ({ x: 9.75, y, w: 0.5, h });

describe("walking route", () => {
  it("goes through the doorway, never through the wall", () => {
    const path = findRoute([wall(0, 6), wall(9, 1)], rooms.slice(0, 2), { x: 3, y: 2 }, { x: 17, y: 2 });
    expect(path).toBeTruthy();
    const cross = path.slice(1).map((q, i) => [path[i], q]).find(([p, q]) => p.x <= 10 && q.x >= 10), t = (10 - cross[0].x) / (cross[1].x - cross[0].x || 1), y = cross[0].y + t * (cross[1].y - cross[0].y);
    expect(y).toBeGreaterThan(6.6); expect(y).toBeLessThan(8.4);
  });
  it("says so when there is no way", () => { expect(findRoute([wall(-1, 12)], rooms.slice(0, 2), { x: 3, y: 2 }, { x: 17, y: 2 })).toBeNull(); });
  it("starts the tour in the living room and skips closets", () => { expect(tourStops({ rooms })).toEqual([0, 1]); });
});
