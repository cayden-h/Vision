/** A map of empty home lots in any Texas city, taken from county records. */
import { useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { Segmented, dollars, number } from "../ui/controls";
import { findEmpty, locate } from "./places";
import { shortAddress } from "./shape";
import Search from "./Search";

const CITIES = [["San Antonio", 29.4005, -98.5205], ["Houston", 29.8105, -95.3805], ["Dallas", 32.7305, -96.7805], ["Austin", 30.2805, -97.7005], ["McKinney", 33.2005, -96.6205], ["Denton", 33.2105, -97.1305], ["Conroe", 30.3105, -95.4605], ["Brownsville", 25.9305, -97.4905]];
const CLOSE = 14, SHOWN = 40;

export default function FindLand({ from, home, onOpen, onClose }) {
  const box = useRef(null), map = useRef(null), dots = useRef(null), marks = useRef(new Map()), open = useRef(onOpen); open.current = onOpen;
  const [city, setCity] = useState(from.city || null), [found, setFound] = useState({ lots: [], busy: true }), [fitting, setFitting] = useState(true), [sort, setSort] = useState("price"), [over, setOver] = useState(null), [far, setFar] = useState(false), [note, setNote] = useState(null), [offline, setOffline] = useState(false);
  useEffect(() => {
    const m = (map.current = L.map(box.current, { zoomControl: false }).setView([from.lat, from.lon], 15)); L.control.zoom({ position: "bottomright" }).addTo(m); dots.current = L.layerGroup().addTo(m);
    const tiles = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "© <a href='https://www.openstreetmap.org/copyright'>OpenStreetMap</a>" }).addTo(m); tiles.on("tileerror", () => setOffline(true)); tiles.on("tileload", () => setOffline(false));
    let t, stop;
    const look = () => { clearTimeout(t); stop?.abort(); if (m.getZoom() < CLOSE) { setFar(true); setFound({ lots: [], busy: false }); return; } setFar(false); setFound((f) => ({ ...f, busy: true, error: false })); t = setTimeout(() => { const mine = (stop = new AbortController()), b = m.getBounds(); findEmpty({ west: b.getWest(), south: b.getSouth(), east: b.getEast(), north: b.getNorth() }, mine.signal).then((r) => !mine.signal.aborted && setFound({ ...r, busy: false }), () => !mine.signal.aborted && setFound({ lots: [], busy: false, error: true })); }, 350); };
    m.on("moveend", look); m.on("click", (e) => open.current({ lon: +e.latlng.lng.toFixed(6), lat: +e.latlng.lat.toFixed(6) })); look();
    const watch = new ResizeObserver(() => m.invalidateSize()); watch.observe(box.current);
    return () => { clearTimeout(t); stop?.abort(); watch.disconnect(); m.remove(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const fits = (l) => { const [a, b] = l.size, one = (w, d) => w >= home.w + 10 && d >= home.d + 30; return one(a, b) || one(b, a); };
  const list = useMemo(() => found.lots.map((l) => ({ ...l, fits: fits(l) })).filter((l) => !fitting || l.fits).sort((a, b) => (sort === "price" ? (a.land || 1e9) - (b.land || 1e9) || b.sqft - a.sqft : b.sqft - a.sqft)), [found, fitting, sort, home.w, home.d]); // eslint-disable-line react-hooks/exhaustive-deps
  const priced = list.some((l) => l.land > 0);
  const go = (l) => open.current({ lon: +l.lon.toFixed(6), lat: +l.lat.toFixed(6), lot: l.id });
  useEffect(() => {
    dots.current.clearLayers(); marks.current.clear();
    list.forEach((l) => { const d = L.circleMarker([l.lat, l.lon], { radius: 7, weight: 2, color: "#fff", fillColor: l.fits ? "#17803d" : "#7a7a72", fillOpacity: 1, bubblingMouseEvents: false }).bindTooltip(`${shortAddress(l.address)}${l.land ? `, ${dollars(l.land)}` : ""}`, { direction: "top", offset: [0, -6] }).on("click", () => go(l)).on("mouseover", () => setOver(l.id)).on("mouseout", () => setOver(null)).addTo(dots.current); marks.current.set(l.id, d); });
  }, [list]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { marks.current.forEach((d, id) => { d.setRadius(id === over ? 11 : 7); if (id === over) d.bringToFront(); }); }, [over, list]);
  const view = (lat, lon, zoom = 15) => map.current.setView([lat, lon], zoom);
  const pick = async (p) => { setNote(null); try { const at = await locate(p); if (at.exact) open.current(at); else { setCity(at.city || p.label.split(",")[0]); view(at.lat, at.lon); } } catch (e) { setNote(/\d{3}|fetch|abort/i.test(e.message) ? "The search did not answer. Try again in a moment." : e.message); } };

  return (
    <>
      <div className="land-view find-map"><div ref={box} aria-label="Map of empty lots" />{offline && <p className="land-busy">The map needs an internet connection.</p>}{!offline && (far || found.busy) && <p className="land-busy" role="status">{far ? "Zoom in to see empty lots" : "Looking for empty lots"}</p>}</div>
      <aside className="land-side" aria-label="Find land">
        <Search onPick={pick} label="City, ZIP code or address in Texas" />
        <section>
          <div className="find-head"><h1>Find land</h1><button type="button" onClick={onClose}>Back to 3D</button></div>
          {note && <p className="note" role="alert">{note}</p>}
          <div className="chips" role="group" aria-label="Cities">{CITIES.map(([name, lat, lon]) => <button key={name} type="button" aria-pressed={city === name} onClick={() => { setCity(name); view(lat, lon); }}>{name}</button>)}</div>
          <p className="note">Move the map to look around. Click any house or lot to try your home there.</p>
        </section>
        <section className="find-list">
          <div className="find-head"><h2 role="status">{found.busy ? "Looking" : list.length ? `${list.length}${found.more ? "+" : ""} empty ${list.length === 1 ? "lot" : "lots"} here` : "No empty lots to show"}</h2></div>
          {found.lots.length > 0 && <div className="find-tools"><Segmented hideLabel label="Lots shown" value={fitting} onChange={setFitting} options={[{ value: true, label: "Fits my home" }, { value: false, label: "All" }]} /><Segmented hideLabel label="Order" value={sort} onChange={setSort} options={[{ value: "price", label: "Lowest value" }, { value: "size", label: "Largest" }]} /></div>}
          <ul>{list.slice(0, SHOWN).map((l) => <li key={l.id}><button type="button" data-on={over === l.id || undefined} onPointerEnter={() => setOver(l.id)} onPointerLeave={() => setOver(null)} onFocus={() => setOver(l.id)} onBlur={() => setOver(null)} onClick={() => go(l)}><span><strong>{shortAddress(l.address)}</strong><small>{number(l.sqft)} sq ft, {Math.round(l.size[0])} by {Math.round(l.size[1])} ft{l.fits ? "" : ", too small"}</small></span><b>{l.land ? dollars(l.land) : ""}</b></button></li>)}</ul>
          {list.length > SHOWN && <p className="note">Showing the first {SHOWN}. Zoom in for the rest.</p>}
          {!found.busy && !list.length && <p className="note">{far ? "Zoom in to a neighborhood." : found.error ? "The county records did not answer. Move the map to try again." : !found.county ? "This is outside Texas." : !found.county.by ? `We don’t have a public list of empty lots for ${found.county.name} County yet. You can still click any spot or search an address to see your home there.` : found.lots.length ? "None here are big enough for your home. Choose All, or move the map." : "Move the map or try another city."}</p>}
          {list.length > 0 && <p className="note">These are empty on {found.county.name} County’s records, not listed for sale.{priced ? " Prices are the county’s appraised land values, and sellers often ask for more." : " This county doesn’t publish land values here."} Some may be drainage or shared land.</p>}
          {city && <a className="find-link" href={`https://www.zillow.com/${city.toLowerCase().replace(/[^a-z]+/g, "-")}-tx/land/`} target="_blank" rel="noreferrer">See land for sale in {city} on Zillow</a>}
        </section>
      </aside>
    </>
  );
}
