/**
 * The detail behind each layer: line items, amounts measured from the plan, material prices and local pay.
 *
 * Line items: NAHB, Cost of Constructing a Home 2024, Table 1. National averages for a 2,647 sq ft home, in dollars.
 * Material prices: BLS producer price indexes, monthly and national. Titles checked on FRED.
 * Pay: BLS Occupational Employment and Wage Statistics, May 2025, San Antonio metro area, mean hourly pay.
 */
import { bounds, normaliseStory, wallPieces } from "../house/walls";
import { finishesFor } from "../house/finishes";
import { livingArea } from "../editor/planOps";

export const LINES = {
  site: [["Building permit", 7640], ["Impact fees", 6367], ["Water and sewer connection", 6260], ["Plans and engineering", 6480], ["Other site work", 5972]],
  foundation: [["Digging, footings and concrete", 43002], ["Other", 1747]],
  framing: [["Framing, with roof", 49763], ["Trusses", 12903], ["Metal and steel", 1718], ["Other", 85]],
  sheathing: [["Wall and roof panels", 6513]],
  roof: [["Roofing", 16732]],
  systems: [["Plumbing", 27180], ["Electrical", 27383], ["Heating and cooling", 26938], ["Other", 817]],
  insulation: [["Insulation", 6992]],
  drywall: [["Drywall", 13962]],
  outside: [["Outside wall finish", 24450], ["Windows and outside doors", 15990], ["Other", 338]],
  inside: [["Cabinets and countertops", 19056], ["Floors", 15388], ["Trim, inside doors and mirrors", 12920], ["Paint", 11150], ["Plumbing fixtures", 7922], ["Appliances", 7499], ["Lights", 5392], ["Fireplace", 2378], ["Other", 732]],
  yard: [["Driveway", 9635], ["Planting", 9269], ["Deck, patio or porch", 4722], ["Cleanup", 3183], ["Other", 9737]],
};
const sum = (list, of) => list.reduce((n, v) => n + of(v), 0);

/** Splits what a layer costs here in the same proportions as the national survey. */
export function linesFor(layer) { const all = LINES[layer.id], total = sum(all, (l) => l[1]); return all.map(([label, v]) => ({ label, cost: (layer.cost * v) / total })); }

/** NAHB: construction 428,215, builder overhead 38,248, profit 72,971. A contract price holds all three. */
export const MARGIN = { overhead: 38248 / 539434, profit: 72971 / 539434 };

/** Amounts read from the plan itself. */
export function measure(stories) {
  const list = stories.map(normaliseStory), look = finishesFor(stories[0]), ground = list[0], box = bounds(stories), areaOf = (rooms) => sum(rooms, (r) => r.w * r.h), length = (s, out) => sum(wallPieces(s.rooms).filter((p) => p.exterior === out), (p) => p.b - p.a);
  const windows = list.flatMap((s) => s.windows), doors = list.flatMap((s) => s.doors), outDoors = doors.filter((d) => d.isExterior), glass = sum(windows, (w) => w.width * w.height), openings = glass + sum(outDoors, (d) => d.width * d.height);
  const slab = areaOf(ground.rooms), edge = length(ground, true), slope = look.roofShape === "flat" ? 1 : Math.hypot(1, look.pitch), outer = sum(list, (s) => length(s, true) * s.wallHeight), inner = sum(list, (s) => length(s, false) * s.wallHeight);
  return {
    living: livingArea(stories), slab, edge, box, concrete: (slab / 3 + edge * 1.5) / 27, roof: (slab + edge * 1.4) * slope, walls: outer - openings, drywall: outer + inner * 2 - openings - sum(doors.filter((d) => !d.isExterior), (d) => d.width * d.height * 2) + sum(list, (s) => areaOf(s.rooms)),
    insulated: outer - openings + slab, windows: windows.length, glass, outDoors: outDoors.length, inDoors: doors.length - outDoors.length, baths: list.flatMap((s) => s.rooms).filter((r) => r.type === "bathroom").length, wallRun: sum(list, (s) => length(s, true) + length(s, false)),
  };
}
const ft2 = "sq ft";
/** What to show for each layer: [name, amount, unit]. The first one is used for a price per unit. */
export const amountsFor = (id, m) => ({
  site: [], foundation: [["Slab", m.slab, ft2], ["Concrete, about", m.concrete, "cu yd"], ["Outside edge", m.edge, "ft"]], framing: [["Living area", m.living, ft2], ["Walls to frame", m.wallRun, "ft"]], sheathing: [["Walls and roof", m.walls + m.roof, ft2]], roof: [["Roof", m.roof, ft2]],
  systems: [["Living area", m.living, ft2], ["Bathrooms", m.baths, ""]], insulation: [["Walls and ceiling", m.insulated, ft2]], drywall: [["Drywall", m.drywall, ft2]], outside: [["Outside walls", m.walls, ft2], ["Windows", m.windows, ""], ["Outside doors", m.outDoors, ""]], inside: [["Living area", m.living, ft2], ["Inside doors", m.inDoors, ""]], yard: [],
})[id];

/** BLS series behind each layer. Materials change the series, so brick shows brick prices. */
export function marketFor(id, choice) {
  const pick = { foundation: ["WPU1333", "Ready-mix concrete"], framing: choice === "steel" ? ["WPU1017", "Steel"] : choice === "block" ? ["WPU1333", "Ready-mix concrete"] : ["WPU0811", "Softwood lumber"], sheathing: ["WPU083", "Plywood"], roof: { metal: ["WPU1017", "Steel"], clay: ["WPU1342", "Brick and clay tile"] }[choice] || ["WPU1361", "Asphalt roofing"], systems: ["WPU102502", "Copper and brass"], insulation: ["WPU1392", "Insulation"], drywall: ["WPU137", "Gypsum"], outside: choice === "brick" ? ["WPU1342", "Brick and clay tile"] : ["WPU1311", "Flat glass"], inside: ["WPU0621", "Paint"], yard: ["WPU1333", "Ready-mix concrete"] }[id];
  return pick ? { series: pick[0], label: pick[1] } : null;
}
export const ALL_INPUTS = "WPUIP2311001";

/** Mean hourly pay in the San Antonio metro area, before taxes, insurance and the contractor’s markup. */
export const PAY = { foundation: ["Concrete finishers", 23.4], framing: ["Carpenters", 23.79], sheathing: ["Carpenters", 23.79], roof: ["Roofers", 21.68], systems: ["Electricians", 27.42, "Plumbers", 27.87, "Heating and cooling technicians", 28.44], insulation: ["Insulation workers", 23.32], drywall: ["Drywall installers", 23.04], outside: ["Carpenters", 23.79], inside: ["Painters", 21.39, "Tile setters", 22.57], yard: ["Laborers", 20.14] };

/** Average days a month with at least 0.1 inch of rain in San Antonio, 2016 to 2025, from Open-Meteo’s weather archive. */
export const RAIN = [4.8, 4.7, 5.9, 8.3, 10.9, 7.2, 5.5, 5.3, 6.0, 5.9, 6.1, 4.4];

/** The four parts of a build. Cost and schedule use the same colors. */
export const PARTS = { ground: { label: "Permits and ground", hue: 65 }, shell: { label: "Structure and outside", hue: 255 }, walls: { label: "Inside the walls", hue: 310 }, finish: { label: "Finishes and yard", hue: 160 } };
export const partOf = { site: "ground", foundation: "ground", framing: "shell", sheathing: "shell", roof: "shell", outside: "shell", systems: "walls", insulation: "walls", drywall: "walls", inside: "finish", yard: "finish" };
