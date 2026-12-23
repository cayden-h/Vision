/** Names, sizes and marks for a drawing set, all read from the plan itself. */
import { alongX, normaliseStory, roomAt, wallPieces } from "../house/walls";
import { wallHeightOf } from "../house/buildHouse";

/** 12.5 to 12′ 6″ */
export const ftIn = (v) => { const t = Math.round(v * 12); return `${Math.floor(t / 12)}′ ${t % 12}″`; };
/** Inches, the way doors and windows are ordered. Garage doors read better in feet. */
export const inches = (v) => (v >= 7.75 ? ftIn(v) : `${Math.round(v * 12)}″`);

export const openingName = (o, window) => (window ? "Window" : o.isGarageDoor ? "Garage door" : o.isFrontDoor ? "Front door" : o.glass ? "Patio door" : o.open ? (o.width < 5 ? "Open doorway" : "Wide opening") : o.isExterior ? "Outside door" : "Inside door");

/**
 * Gives every door and window a mark. Openings of the same kind and size share one, as on real plans.
 * Returns the floors in full, the list of marks, and the mark of each opening.
 */
export function markOpenings(plans) {
  const floors = plans.map(normaliseStory), groups = new Map(), of = new Map();
  floors.forEach((s, level) => [[s.doors, false], [s.windows, true]].forEach(([list, window]) => list.forEach((o) => {
    const name = openingName(o, window), key = [name, inches(o.width), inches(o.height), window ? inches(o.sillHeight) : ""].join("|");
    if (!groups.has(key)) groups.set(key, { window, name, width: o.width, height: o.height, sill: window ? o.sillHeight : null, count: 0, rooms: new Set() });
    const g = groups.get(key); g.count += 1; of.set(o, g);
    const sides = alongX(o) ? [roomAt(s.rooms, o.x, o.y - 0.4), roomAt(s.rooms, o.x, o.y + 0.4)] : [roomAt(s.rooms, o.x - 0.4, o.y), roomAt(s.rooms, o.x + 0.4, o.y)];
    // An inside door is named after the smaller room it serves.
    const room = sides.filter(Boolean).sort((a, b) => a.w * a.h - b.w * b.h)[0]; if (room?.label) g.rooms.add(plans.length > 1 ? `${room.label} (floor ${level + 1})` : room.label);
  })));
  const list = [...groups.values()], n = { D: 0, W: 0 };
  list.forEach((g) => { const k = g.window ? "W" : "D"; g.mark = `${k}${(n[k] += 1)}`; g.rooms = [...g.rooms]; });
  return { floors, list, markOf: (o) => of.get(o)?.mark };
}

/** Every room with its size and ceiling. */
export const roomList = (floors) => floors.flatMap((s, level) => s.rooms.map((r) => ({ id: `${level}-${r.id}`, level, label: r.label || "Room", w: r.w, d: r.h, area: r.w * r.h, ceiling: wallHeightOf(s), type: r.type })));

/** Points where the outside wall turns or steps, along one side of a floor. */
export function wallStops(rooms, side) {
  const across = side === "top" || side === "bottom", open = side === "bottom" || side === "left" ? "low" : "high";
  const stops = wallPieces(rooms).filter((p) => p.exterior && (p.axis === "h") === across && !p[open]).flatMap((p) => [p.a, p.b]);
  return [...new Set(stops.map((v) => Math.round(v * 100) / 100))].sort((a, b) => a - b);
}
