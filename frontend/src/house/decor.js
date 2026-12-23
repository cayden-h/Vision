/** What makes a room feel lived in and is not on the plan: ceiling lights, fans and pictures on empty wall. */
import { alongX } from "./walls";
import { itemType } from "./furniture";
import { ceilingLights } from "./light";

const TALL = new Set(["bookcase", "fridge", "wardrobe", "dresser", "tv", "counter", "oven", "vanity", "shower", "tub", "rack", "workbench", "sink", "bench", "desk"]);
const TURN = { top: 0, bottom: Math.PI, left: Math.PI / 2, right: -Math.PI / 2 };
const HUNG = { living: 3.4, bedroom: 3, dining: 3, hallway: 2.6, entry: 2.4, office: 3 };

/** Middle of the best empty stretch of wall for a picture `w` feet wide, or null. */
export function emptyWall(room, openings, items, w) {
  let best = null;
  for (const wall of ["top", "left", "right", "bottom"]) {
    const h = wall === "top" || wall === "bottom", at = wall === "top" ? room.y + room.h : wall === "bottom" ? room.y : wall === "left" ? room.x : room.x + room.w, a = h ? room.x : room.y, len = h ? room.w : room.h;
    const taken = openings.filter((o) => alongX(o) === h && Math.abs((h ? o.y : o.x) - at) < 0.7).map((o) => { const c = h ? o.x : o.y; return [c - o.width / 2 - 0.6, c + o.width / 2 + 0.6]; });
    const against = items.filter((i) => { const gap = wall === "top" ? at - i.y - i.h : wall === "bottom" ? i.y - at : wall === "left" ? i.x - at : at - i.x - i.w; return gap > -0.5 && gap < 1.2; }).map((i) => ({ type: itemType(i), a: h ? i.x : i.y, b: h ? i.x + i.w : i.y + i.h }));
    against.filter((i) => TALL.has(i.type)).forEach((i) => taken.push([i.a, i.b]));
    const over = against.find((i) => i.type === "bed" || i.type === "sofa");
    for (let s = a + w / 2 + 0.8; s <= a + len - w / 2 - 0.8; s += 0.25) {
      if (taken.some(([p, q]) => s + w / 2 > p && s - w / 2 < q)) continue;
      const aim = over ? (over.a + over.b) / 2 : a + len / 2, score = Math.abs(s - aim) - (over ? 6 : 0) + (len < 7 ? 3 : 0);
      if (!best || score < best.score) best = { wall, x: h ? s : at, y: h ? at : s, score };
    }
  }
  return best;
}

export function addDecor(level, index, house, { ceiling, furniture }) {
  const openings = [...level.doors, ...level.windows], items = level.placed_items || [];
  const lights = ceilingLights({ levels: house.levels, toScene: house.toScene }).filter((l) => l.level === index);
  lights.forEach((l) => {
    if (l.shop) { ceiling.box("white", 0.7, 0.16, 5, l.x, l.y - 1.2, l.z); ceiling.box("downlight", 0.5, 0.03, 4.8, l.x, l.y - 1.23, l.z); for (const s of [-1, 1]) ceiling.box("steel", 0.03, 1.1, 0.03, l.x, l.y - 1.05, l.z + s * 2); return; }
    ceiling.tube("white", 0.31, 0.03, l.x, l.y - 0.01, l.z, { sides: 28 }); ceiling.tube("downlight", 0.23, 0.02, l.x, l.y - 0.02, l.z, { sides: 28 });
  });
  level.rooms.forEach((r, i) => {
    const [x, z] = house.toScene(r.x + r.w / 2, r.y + r.h / 2), mine = lights.filter((l) => l.index === i);
    if (["living", "bedroom"].includes(r.type) && Math.min(r.w, r.h) >= 10 && !mine.some((l) => Math.hypot(l.x - x, l.z - z) < 2.6)) ceiling.model("ceiling_fan", x, level.base + level.height - 1.25, z, { w: 4.4 });
    const wide = HUNG[r.type]; if (!wide || r.kind === "shop") return;
    const spot = emptyWall(r, openings, items, wide); if (!spot) return;
    const [px, pz] = house.toScene(spot.x, spot.y), turn = TURN[spot.wall];
    furniture.model(`print${(i + index) % 3}`, px + Math.sin(turn) * 0.34, level.base + 4.7, pz + Math.cos(turn) * 0.34, { turn, w: wide });
  });
}
