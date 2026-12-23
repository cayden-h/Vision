import { addDays } from "../project/build";

/**
 * Invented builders, so the whole process can be tried without real companies.
 * `rate` is an invented price level: 1 means the middle of the estimate for this home. `pace` does the same for build time.
 * `look` is the style of the sample home in the picture, which is drawn by this app.
 */
export const BUILDERS = [
  { id: 1, name: "Quillstone Homes", initials: "QH", specialty: "Custom homes", location: "Alamo Heights", distance: "4.2 mi", rating: 4.9, projectsCompleted: 84, description: "Custom homes with careful framing and weekly updates.", tags: ["Craftsman", "Modern"], hue: 150, rate: 1.07, pace: 1.05, wait: 10, includes: ["Weekly photo updates", "Two design meetings", "Two-year workmanship warranty"], look: "Craftsman" },
  { id: 2, name: "Tandorra Urban", initials: "TU", specialty: "Small lots", location: "Southtown", distance: "2.1 mi", rating: 4.7, projectsCompleted: 156, description: "Narrow and corner lots close to the center of town.", tags: ["Urban", "Two-story"], hue: 5, rate: 1.02, pace: 0.95, wait: 6, includes: ["Lot survey", "City permit handling", "One-year workmanship warranty"], look: "Colonial" },
  { id: 3, name: "Marrowick Build", initials: "MB", specialty: "Custom homes", location: "Stone Oak", distance: "15.8 mi", rating: 5, projectsCompleted: 31, description: "Larger homes with detailed interior work.", tags: ["Traditional", "Large"], hue: 310, rate: 1.21, pace: 1.2, wait: 16, includes: ["Interior designer", "Custom cabinets", "Five-year workmanship warranty"], look: "Mediterranean" },
  { id: 4, name: "Fennimark Homes", initials: "FH", specialty: "Starter homes", location: "Converse", distance: "13.4 mi", rating: 4.5, projectsCompleted: 420, description: "Simple plans built to a firm budget.", tags: ["Affordable", "Ranch"], hue: 255, rate: 0.89, pace: 0.85, wait: 4, includes: ["Fixed price after design", "Standard finish package", "One-year workmanship warranty"], look: "Ranch" },
  { id: 5, name: "Ostrella Design Build", initials: "OD", specialty: "Energy saving", location: "Monte Vista", distance: "3.0 mi", rating: 4.8, projectsCompleted: 48, description: "Tight, well-insulated homes with low energy bills.", tags: ["Modern", "Insulation"], hue: 195, rate: 1.12, pace: 1.08, wait: 12, includes: ["Energy model", "Air leak test", "Two-year workmanship warranty"], look: "Modern" },
  { id: 7, name: "Pellamoor Homes", initials: "PH", specialty: "Starter homes", location: "Leon Valley", distance: "9.6 mi", rating: 4.6, projectsCompleted: 203, description: "Family homes with plenty of finish choices.", tags: ["Family", "Brick"], hue: 50, rate: 0.96, pace: 0.95, wait: 8, includes: ["Finish showroom visit", "Monthly budget report", "One-year workmanship warranty"], look: "Brick" },
  { id: 6, name: "Brackenworks", initials: "BW", specialty: "Commercial", location: "East Side", distance: "5.6 mi", rating: 4.6, projectsCompleted: 112, description: "Workshops, small warehouses and offices.", tags: ["Workshop", "Metal"], hue: 275, rate: 0.97, pace: 0.9, wait: 7, includes: ["Slab engineering", "Overhead door setup", "One-year workmanship warranty"], look: "Workshop", commercial: true },
];
export const SPECIALTIES = ["All specialties", ...new Set(BUILDERS.map((b) => b.specialty))];

const round = (v) => Math.round(v / 1000) * 1000;
/** What this home would cost on average with one builder. The estimate is real; the builder's price level is a sample. */
export function quoteFrom(builder, price, weeks, now = new Date()) {
  if (!!builder.commercial !== !!price.commercial) return null;
  const average = round(price.range.mid * builder.rate);
  return { average, low: round(average * 0.93), high: round(average * 1.08), perFoot: average / price.sqft, against: builder.rate - 1, months: Math.round((weeks * builder.pace) / 4.345), start: addDays(now, builder.wait * 7) };
}
