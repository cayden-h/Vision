/**
 * Monthly material prices, live from the Bureau of Labor Statistics. A saved copy shows until one loads, and offline.
 * Browsers may only ask for one series at a time, and about 25 a day without a key, so each is asked for when shown and kept for a week.
 */
import { useEffect, useState } from "react";
import saved from "../data/prices.json";

export const SAVED_ON = saved.saved;
const KEY = "vision:prices:v2", WEEK = 7 * 86400000, asked = new Map();
const kept = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
async function load(id) {
  const old = kept()[id]; if (old && Date.now() - old.at < WEEK) return old.list;
  const d = await (await fetch(`https://api.bls.gov/publicAPI/v1/timeseries/data/${id}`, { signal: AbortSignal.timeout(12000) })).json(), list = (d.Results?.series?.[0]?.data || []).filter((p) => p.period !== "M13" && Number(p.value) > 0).map((p) => [`${p.year}-${p.period.slice(1)}`, Number(p.value)]).reverse();
  if (d.status !== "REQUEST_SUCCEEDED" || list.length < 13) throw new Error("No prices");
  try { localStorage.setItem(KEY, JSON.stringify({ ...kept(), [id]: { at: Date.now(), list } })); } catch { /* It loads again next time. */ }
  return list;
}
/** One price series: `list` of [month, index] and whether it is live. */
export function usePrice(id) {
  const [got, setGot] = useState({});
  useEffect(() => { let on = true; if (!asked.has(id)) asked.set(id, load(id)); asked.get(id).then((list) => on && setGot({ id, list }), () => asked.delete(id)); return () => { on = false; }; }, [id]);
  return got.id === id ? { list: got.list, live: true } : { list: saved.series[id], live: false };
}
/** Change over the last 12 months, and the points to draw. */
export function trend(list) {
  const points = list.slice(-25), [month, now] = points.at(-1), [y, m] = month.split("-"), before = list.find((p) => p[0] === `${y - 1}-${m}`);
  return { points, month: new Date(Number(y), Number(m) - 1, 1).toLocaleDateString("en-US", { month: "long", year: "numeric" }), change: before ? (now / before[1] - 1) * 100 : null };
}
