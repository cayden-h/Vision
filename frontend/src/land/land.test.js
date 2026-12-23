import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { bestSpot, blankPlace, checkSpot, doorView, drawnLots, frontOfHome, missingCourts, lotAt, lotFrame, onLot, placed, projector, streetFacts, unplaced } from "./shape";
import { COUNTIES } from "./counties";
import { areaCosts, payment } from "./areaCosts";
import living from "../data/living.json";

const load = (id) => JSON.parse(readFileSync(`public/land/${id}.json`)), home = [[-31, -20], [31, -20], [31, 20], [-31, 20]];
describe("real lots", () => {
  for (const [id, address, width] of [["jeanette", "322 JEANETTE", 84], ["linkwood", "7622 LINKWOOD", 96]]) it(`${id}: the sample lot is empty, faces its street and fits a home`, () => {
    const place = load(id), scene = lotFrame(place, place.parcels.find((p) => p.address.startsWith(address)).id);
    expect(onLot(scene.lot.ring, scene.buildings)).toHaveLength(0); expect(Math.abs(scene.lot.width - width)).toBeLessThan(3);
    expect(scene.lot.ring.reduce((n, p) => n + p[1], 0) / scene.lot.ring.length).toBeLessThan(0);
    const spot = bestSpot(scene.lot, home, streetFacts(scene).setback); expect(checkSpot(scene.lot, home, spot).ok).toBe(true);
  });
  it("holds no owner names", () => ["jeanette", "linkwood"].forEach((id) => expect(JSON.stringify(load(id))).not.toMatch(/owner/i)));
});
describe("placing a home", () => {
  const scene = lotFrame(blankPlace(80, 130), 1);
  it("moves there and back", () => { const at = { x: 7, z: -50, turn: 30 }, p = unplaced(placed([12, -4], at), at); expect(p[0]).toBeCloseTo(12); expect(p[1]).toBeCloseTo(-4); });
  it("says when it is too close or outside", () => { expect(checkSpot(scene.lot, home, { x: 0, z: -60, turn: 0 }).ok).toBe(true); expect(checkSpot(scene.lot, home, { x: 0, z: -30, turn: 0 }).short.front).toBeGreaterThan(5); expect(checkSpot(scene.lot, home, { x: 30, z: -60, turn: 0 }).short.out).toBeGreaterThan(5); });
});
describe("the front of the home", () => {
  const box = { x0: 0, x1: 62, y0: 0, y1: 40, w: 62, d: 40 }, room = { x: 0, y: 0, w: 62, h: 40 }, door = (side, x, y) => frontOfHome({ rooms: [room], doors: [{ side, x, y, width: 3, isFrontDoor: true }] }, box);
  const doors = { top: door("top", 30, 0), bottom: door("bottom", 30, 40), left: door("left", 0, 20), right: door("right", 62, 20) };
  it("reads which side the front door is on", () => expect(Object.values(doors).map((d) => d.turn)).toEqual([0, 180, -90, 90]));
  it("turns every plan so its front door faces the street", () => { const scene = lotFrame(blankPlace(100, 150), 1); for (const front of Object.values(doors)) { const at = bestSpot(scene.lot, home, 25, front, scene), d = placed(front.at, at), c = placed([0, 0], at); expect(checkSpot(scene.lot, home, at).ok).toBe(true); expect(d[1]).toBeGreaterThan(c[1] + 15); expect(doorView(scene, at, front).ahead).toBe(true); } });
  it("finds a court the street map leaves out", () => {
    const lot = (n, x, z) => ({ address: `${n} OAK CT`, ring: [[x, z], [x + 90, z], [x + 90, z + 90], [x, z + 90]] }), streets = [{ name: "Oak Dr", width: 28, path: [[-300, 200], [300, 200]] }], lots = [lot(1, -120, 60), lot(2, 30, 60), lot(3, -120, -40), lot(4, 30, -40), lot(5, -45, -150)];
    const [court] = missingCourts(lots, streets); expect(court.name).toBe("OAK CT"); expect(court.path[0][1]).toBeCloseTo(200); expect(missingCourts(lots, [...streets, { ...court, name: "Oak Ct" }])).toHaveLength(0);
  });
  it("goes sideways only when the lot is too narrow", () => { const scene = lotFrame(blankPlace(55, 150), 1), at = bestSpot(scene.lot, home, 25, doors.top, scene); expect(checkSpot(scene.lot, home, at).ok).toBe(true); expect([90, 270]).toContain(at.turn); expect(doorView(scene, at, doors.top).ahead).toBe(false); });
});
describe("anywhere in Texas", () => {
  const road = { name: "Elm St", width: 28 }, feet = projector(-95.66, 29.9), deg = (list) => list.map(feet.degrees), box = (x, z, w, d) => deg([[x, z], [x + w, z], [x + w, z + d], [x, z + d]]);
  const place = { lon: -95.66, lat: 29.9, reach: 420, walks: [], streets: [{ ...road, path: deg([[-400, 60], [400, 60]]) }], buildings: [{ id: 1, height: 14, ring: box(-25, -30, 50, 40) }, { id: 2, height: 14, ring: box(45, -30, 50, 40) }, { id: 3, height: 9, ring: box(-20, -70, 12, 10) }] };
  it("draws a lot around each home, facing its street, without overlap", () => {
    const parcels = drawnLots(place, "12 Elm St, Waco, TX"); expect(parcels).toHaveLength(2); expect(parcels[0].address).toMatch(/^12 Elm/);
    const scene = lotFrame({ ...place, parcels }, 1); expect(onLot(scene.lot.ring, scene.buildings).map((b) => b.id)).toContain(1); expect(scene.lot.street).toBe("Elm St"); expect(scene.lot.width).toBeGreaterThan(52); expect(scene.lot.width).toBeLessThan(82);
  });
  it("draws a plain lot where nothing stands", () => { const parcels = drawnLots({ ...place, buildings: [] }, "14 Elm St, Waco, TX"); expect(parcels).toHaveLength(1); expect(lotFrame({ ...place, buildings: [], parcels }, "point").lot.width).toBe(70); });
  it("tells Court from Drive when finding an address", () => { const ring = box(0, 0, 10, 10), parcels = [{ id: "d", address: "1200 SAMPLE OAKS DR, HOUSTON, TX 77002", ring }, { id: "c", address: "1200 SAMPLE OAKS CT, HOUSTON, TX 77002", ring }]; expect(lotAt({ ...place, parcels }, -95.66, 29.9, "1200 Sample Oaks Court, Houston, TX")).toBe("c"); });
  it("never asks a county for owner names", () => Object.values(COUNTIES).forEach((c) => expect(c.fields).not.toMatch(/own|name1|taxpa|mail|py_|file_as/i)));
  it("reads each county’s address into street, city and ZIP", () => expect(COUNTIES[48453].read({ PROP_ID: 1, situs_address: "  1814 MAPLE AVE AUSTIN TX 78702" }).address).toBe("1814 MAPLE AVE, AUSTIN, TX 78702"));
});
describe("cost to live", () => {
  it("works out a loan payment", () => expect(payment(300000, 7.15)).toBeCloseTo(2026.2, 0));
  it("has insurance for all 254 counties and falls back to Texas", () => { expect(Object.values(living.counties).filter((c) => c[1] > 500)).toHaveLength(254); expect(areaCosts("48201", "77002")).toMatchObject({ premium: 4144, homeWhere: "77002", hoa: 95 }); expect(areaCosts("48301", null).hoaWhere).toBe("Texas"); });
});
