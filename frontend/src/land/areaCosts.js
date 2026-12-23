/** What a lot costs to buy and live on. Public averages only: no record says what one home will pay. */
import saved from "../data/living.json";

export const RATE = { value: saved.rate, date: saved.rateDate };
/** Price per square foot to clear a home. Published guides give about $4 to $10, and this is the middle. */
export const CLEAR = 7;
/** Cutting one tree and grinding its stump. Our guess from national averages: about $906 (This Old House) and $370 (Angi), read 2026-12-23. */
export const TREE = 1250;
const zipIn = (text) => /\b(7[5-9]\d{3})(?:-\d{4})?\s*$/.exec(text || "")?.[1] || null;
/** ZIP code of a lot, or the most common one on its street. */
export function zipOf(place, parcel) {
  const own = zipIn(parcel.address); if (own) return own;
  const seen = new Map(); place.parcels.forEach((p) => { const z = zipIn(p.address); if (z) seen.set(z, (seen.get(z) || 0) + 1); }); return [...seen].sort((a, b) => b[1] - a[1])[0]?.[0] || null;
}
/** Yearly and monthly averages for an area. `where` names the area each number covers. */
export function areaCosts(countyId, zip) {
  const [name, premium, coverage, tax, value, power, hoa] = saved.counties[countyId] || [], county = name ? `${name} County` : "Texas", local = saved.zips[zip];
  return {
    county, premium: premium || saved.state.premium, coverage: coverage || null, insuranceWhere: premium ? county : "Texas",
    tax: local?.[0] ?? tax ?? saved.state.tax, value: local?.[1] ?? value ?? saved.state.value, homeWhere: local ? zip : name ? county : "Texas",
    power: power || saved.state.power, powerWhere: power ? county : "Texas", hoa: hoa || saved.state.hoa, hoaWhere: hoa ? county : "Texas",
  };
}
export const payment = (loan, rate, years = 30) => { const r = rate / 1200, n = years * 12; return r ? (loan * r) / (1 - (1 + r) ** -n) : loan / n; };
/** Monthly cost of a finished home: the loan, tax, insurance, fee and power. */
export function monthly({ total, worth, build, down, rate, hoa, costs }) {
  const lines = { loan: payment(total * (1 - down / 100), rate), tax: (worth * (costs.tax / costs.value)) / 12, insurance: (costs.premium * (costs.coverage ? build / costs.coverage : 1)) / 12, hoa: hoa ? costs.hoa : 0, power: costs.power };
  return { ...lines, sum: Object.values(lines).reduce((n, v) => n + v, 0) };
}
