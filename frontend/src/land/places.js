/**
 * Finds real lots and what stands around them, from public records. No key or account is needed, and owner names are never asked for.
 *
 * Lots, addresses, sizes and appraised values: county appraisal districts that publish them (see counties.js). In other counties the lots are drawn by us.
 * Year built in Bexar County: its parcel layer (an older copy, so newer homes can be missing).
 * Building outlines and heights: USA Structures, FEMA and Oak Ridge National Laboratory.
 * Streets, paved width, sidewalks, zoning in Bexar County: City of San Antonio. Streets elsewhere, and county lines: U.S. Census Bureau. Flood zone: FEMA. Ground height: USGS.
 * Address search: Esri. Only the lot found in the public record is saved, not the search result.
 * Photos: USGS (public domain, saved for the sample streets) and Esri World Imagery (live).
 */
import { area, blankPlace, drawnLots, inFeet, inside, lotSize, open, projector, toPath } from "./shape";
import { COUNTIES, lotFrom } from "./counties";
import { findTrees, roofColour } from "./photo";

const CITY = "https://services.arcgis.com/g1fRTDLeMgspWrYp/arcgis/rest/services", COUNTY = "https://maps.bexar.org/arcgis/rest/services/Parcels/MapServer/0";
const STRUCTURES = "https://services2.arcgis.com/FiaPA4ga0iQKduv3/arcgis/rest/services/USA_Structures_View/FeatureServer/0", FLOOD = "https://hazards.fema.gov/arcgis/rest/services/public/NFHL/MapServer/28", GROUND = "https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer";
const ESRI = "https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer", USGS = "https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer";
const TIGER = "https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb", GEOCODE = "https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer";
const REACH = 420, KEY = "vision:places:v2", BEXAR = "48029";

/** Two streets saved in the app, so this screen works without the internet. */
export const SAMPLES = [
  { id: "jeanette", label: "Jeanette Dr", about: "Empty lot between 1960s homes", lot: "322 JEANETTE" },
  { id: "linkwood", label: "Linkwood St", about: "Empty lot between newer homes", lot: "7622 LINKWOOD" },
];

/** The lot a project sits on: the one picked, or the empty lot a saved street starts with. */
export function lotIdOf(place, picked) {
  if (place.parcels.some((p) => p.id === picked)) return picked;
  const s = SAMPLES.find((q) => q.id === place.id);
  return (s && place.parcels.find((p) => p.address.startsWith(s.lot))?.id) ?? place.parcels[0].id;
}
export const openPlace = (land) => (land?.kind === "own" ? Promise.resolve(blankPlace(land.width, land.depth)) : land?.kind === "point" ? loadPlace(land.lon, land.lat, land) : loadSample(land?.id || SAMPLES[0].id));

async function ask(url, params, { wait = 20000, signal } = {}) {
  const stop = new AbortController(), t = setTimeout(() => stop.abort(), wait); signal?.addEventListener("abort", () => stop.abort());
  try {
    const r = await fetch(`${url}?${new URLSearchParams({ f: "json", ...params })}`, { signal: stop.signal }); if (!r.ok) throw new Error(`${r.status}`);
    const d = await r.json(); if (d.error) throw new Error(d.error.message || "The map service refused the request"); return d;
  } finally { clearTimeout(t); }
}
const boxAround = (lon, lat) => { const { degrees } = projector(lon, lat), [x0, y0] = degrees([-REACH, REACH]), [x1, y1] = degrees([REACH, -REACH]); return `${x0},${y0},${x1},${y1}`; };
const within = (box, fields, more) => ({ where: "1=1", geometry: box, geometryType: "esriGeometryEnvelope", inSR: 4326, outSR: 4326, spatialRel: "esriSpatialRelIntersects", outFields: fields, returnGeometry: true, geometryPrecision: 7, ...more });
const at = (lon, lat, fields) => ({ geometry: `${lon},${lat}`, geometryType: "esriGeometryPoint", inSR: 4326, spatialRel: "esriSpatialRelIntersects", outFields: fields, returnGeometry: false });
const whole = (v) => (/^\d+$/.test(String(v ?? "").trim()) ? Number(v) : 0);
const paths = (list, map) => (list.features || []).flatMap((f) => (f.geometry?.paths || []).map((path) => ({ ...map(f.attributes), path })));

const memory = new Map();
const saved = () => { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch { return []; } };
/** Keeps the last three streets, so a chosen lot opens again without waiting. */
function keep(place) { memory.set(place.id, place); try { localStorage.setItem(KEY, JSON.stringify([place, ...saved().filter((p) => p.id !== place.id)].slice(0, 3))); } catch { /* A full store only means it loads again next time. */ } }

export async function loadSample(id) {
  if (memory.has(id)) return memory.get(id);
  const r = await fetch(`/land/${id}.json`); if (!r.ok) throw new Error("The saved street is missing."); const place = await r.json(); memory.set(id, { ...place, sample: true, county: { id: BEXAR, name: "Bexar", by: COUNTIES[BEXAR].by } }); return memory.get(id);
}

/** The Texas county a point is in, or null outside Texas. */
async function countyAt(lon, lat, signal) {
  const d = await ask(`${TIGER}/State_County/MapServer/1/query`, at(lon, lat, "GEOID,BASENAME"), { wait: 12000, signal }), a = d.features?.[0]?.attributes;
  return a?.GEOID?.startsWith("48") ? { id: a.GEOID, name: a.BASENAME, by: COUNTIES[a.GEOID]?.by || null } : null;
}

const WIDE = { S1100: 60, S1200: 48, S1400: 28, S1730: 14, S1740: 20 };
async function loadStreets(box, bexar) {
  if (bexar) return paths(await ask(`${CITY}/Streets/FeatureServer/0/query`, within(box, "MSAG_NAME,PavementWidth")), (a) => ({ name: a.MSAG_NAME, width: a.PavementWidth }));
  const lists = await Promise.all([8, 6, 2].map((n) => ask(`${TIGER}/Transportation/MapServer/${n}/query`, within(box, "NAME,MTFCC"))));
  return lists.flatMap((l) => paths(l, (a) => ({ name: a.NAME, width: WIDE[a.MTFCC] || 28 }))).filter((s) => s.width);
}

/** Everything within about 420 feet of a point in Texas. Streets and buildings must load. Where a county has no public lots, they are drawn. */
export async function loadPlace(lon, lat, found = {}) {
  const id = `${lon.toFixed(5)},${lat.toFixed(5)}`, old = memory.get(id) || saved().find((p) => p.id === id); if (old) { memory.set(id, old); return old; }
  const box = boxAround(lon, lat), maybe = (p) => p.catch(() => ({ features: [] })), county = await countyAt(lon, lat); if (!county) throw new Error("That spot is outside Texas.");
  const source = COUNTIES[county.id], bexar = county.id === BEXAR;
  const [lots, buildings, streets, walks, years] = await Promise.all([
    source ? ask(`${source.url}/query`, within(box, source.fields)).catch(() => null) : null, ask(`${STRUCTURES}/query`, within(box, "BUILD_ID,HEIGHT,OCC_CLS", { where: "STATE_FIPS='48'" })), loadStreets(box, bexar),
    bexar ? maybe(ask(`${CITY}/Sidewalks/FeatureServer/0/query`, within(box, "Width"), { wait: 6000 })) : { features: [] }, bexar ? maybe(ask(`${COUNTY}/query`, within(box, "PropID,YrBlt", { returnGeometry: false }), { wait: 6000 })) : { features: [] },
  ]);
  const built = new Map((years.features || []).map((f) => [f.attributes.PropID, f.attributes.YrBlt])), once = new Set();
  const place = {
    id, lon, lat, county, reach: REACH, saved: new Date().toISOString().slice(0, 10), parcels: [],
    buildings: (buildings.features || []).filter((f) => f.geometry?.rings?.[0]).map(({ attributes: a, geometry }) => ({ id: a.BUILD_ID, height: a.HEIGHT, use: a.OCC_CLS, ring: geometry.rings[0] })),
    streets, walks: paths(walks, (a) => ({ width: a.Width })),
  };
  // Records with no account are strips of road, and flats repeat the same outline.
  place.parcels = (lots?.features || []).filter((f) => f.geometry?.rings?.[0]).map((f) => lotFrom(source, f)).filter((p) => p.id && !once.has(p.id) && once.add(p.id)).map((p) => (built.has(p.id) ? { ...p, year: built.get(p.id) } : p));
  if (!place.parcels.length) { place.drawn = source && !lots ? "busy" : "none"; place.parcels = drawnLots(place, found.address); }
  if (!place.parcels.length) throw new Error("No homes or streets on record here. Try a spot closer to a street.");
  if (place.drawn !== "busy") keep(place); else memory.set(id, place);
  return place;
}

const TEXAS = "-106.65,25.84,-93.5,36.5";
/** Texas addresses, streets, cities and ZIP codes that match what was typed. */
export async function findPlaces(text, signal) {
  if (text.trim().length < 3) return [];
  const d = await ask(`${GEOCODE}/suggest`, { text: text.trim(), countryCode: "USA", searchExtent: TEXAS, category: "Address,Postal,Populated Place", maxSuggestions: 8 }, { wait: 9000, signal });
  return (d.suggestions || []).filter((s) => !s.isCollection && /, TX\b/.test(s.text)).map((s) => ({ id: s.magicKey, label: s.text.replace(/, USA$/, "") })).slice(0, 7);
}
/** Where a match is. `exact` means one address, and anything else is an area to look around in. */
export async function locate(pick) {
  const d = await ask(`${GEOCODE}/findAddressCandidates`, { SingleLine: pick.label, ...(pick.id ? { magicKey: pick.id } : {}), countryCode: "USA", searchExtent: TEXAS, outFields: "City,Postal,RegionAbbr,Addr_type", maxLocations: 1 }, { wait: 12000 }), c = d.candidates?.[0];
  if (!c || c.attributes.RegionAbbr !== "TX") throw new Error("That address was not found in Texas.");
  return { lon: +c.location.x.toFixed(6), lat: +c.location.y.toFixed(6), address: pick.label, city: c.attributes.City, zip: c.attributes.Postal || null, exact: /^(PointAddress|StreetAddress|Subaddress|StreetInt)/.test(c.attributes.Addr_type) };
}

/** Empty home lots inside a map view, from the county’s own land codes. */
export async function findEmpty({ west, south, east, north }, signal) {
  const lon = (west + east) / 2, lat = (south + north) / 2, county = await countyAt(lon, lat, signal); if (!county) return { county: null, lots: [] };
  const source = COUNTIES[county.id]; if (!source?.empty) return { county, lots: [] };
  const d = await ask(`${source.url}/query`, within(`${west},${south},${east},${north}`, source.fields, { where: source.empty, resultRecordCount: 400 }), { wait: 15000, signal }), { feet } = projector(lon, lat), once = new Set();
  const lots = (d.features || []).filter((f) => f.geometry?.rings?.[0]).map((f) => lotFrom(source, f)).filter((l) => l.id && !once.has(l.id) && once.add(l.id)).map((l) => {
    const ring = open(l.ring.map(feet)), n = l.ring.length;
    return { ...l, sqft: Math.abs(area(ring)), size: lotSize(ring), lon: l.ring.reduce((t, p) => t + p[0], 0) / n, lat: l.ring.reduce((t, p) => t + p[1], 0) / n };
  }).filter((l) => l.sqft > 3000 && l.sqft < 90000 && l.size[0] > 30 && l.sqft > l.size[0] * l.size[1] * 0.6 && !(l.land > 0 && l.land < 1000) && /[A-Z]/i.test(l.address));
  return { county, lots, more: (d.features || []).length >= 400 };
}

/** Zoning, flood zone and the fall of the ground for one lot, handed over as each service answers. Anything that does not answer is left out. */
export function lotFacts(place, parcel, tell) {
  if (place.own) return;
  const n = parcel.ring.length, lon = parcel.ring.reduce((t, p) => t + p[0], 0) / n, lat = parcel.ring.reduce((t, p) => t + p[1], 0) / n, home = place.sample && SAMPLES.some((s) => s.id === place.id && parcel.address.startsWith(s.lot)), quiet = (p) => p.catch(() => null);
  const corners = parcel.ring.filter((_, i) => i % Math.ceil(n / 12) === 0);
  if (home) tell({ zoning: place.zoning, flood: place.flood, fall: place.fall });
  if (place.county?.id === BEXAR) quiet(ask(`${CITY}/COSA_Zoning/FeatureServer/12/query`, at(lon, lat, "Base,Zoning,BaseDescription"), { wait: 9000 })).then((d) => d?.features?.[0] && tell({ zoning: d.features[0].attributes }));
  quiet(ask(`${FLOOD}/query`, at(lon, lat, "FLD_ZONE,ZONE_SUBTY,SFHA_TF"), { wait: 12000 })).then((d) => d?.features?.[0] && tell({ flood: d.features[0].attributes }));
  if (!home) quiet(ask(`${GROUND}/getSamples`, { geometry: JSON.stringify({ points: corners, spatialReference: { wkid: 4326 } }), geometryType: "esriGeometryMultipoint" }, { wait: 30000 })).then((d) => { const h = (d?.samples || []).map((s) => Number(s.value) * 3.28084).filter((v) => v > 0); if (h.length > 2) tell({ fall: Math.max(...h) - Math.min(...h) }); });
}

const photoUrl = (service, place, size) => `${service}/export?${new URLSearchParams({ bbox: boxAround(place.lon, place.lat), bboxSR: 4326, imageSR: 3857, size: `${size},${size}`, format: "jpg", f: "image" })}`;
function picture(url, wait = 15000) {
  return new Promise((yes, no) => { const i = new Image(), t = setTimeout(() => { i.src = ""; no(new Error("Too slow")); }, wait); i.crossOrigin = "anonymous"; i.onload = () => { clearTimeout(t); yes(i); }; i.onerror = () => { clearTimeout(t); no(new Error("No photo")); }; i.src = url; });
}
const first = async (urls) => { for (const url of urls) { try { return { url, image: await picture(url) }; } catch { /* Try the next source. */ } } return null; };

/** Joins map tiles into one square photo of the place. Tiles load many times faster than one large picture. */
async function tiledPhoto(place, zoom = 20) {
  const [x0, y0, x1, y1] = boxAround(place.lon, place.lat).split(",").map(Number), world = 256 * 2 ** zoom, px = (lon) => ((lon + 180) / 360) * world, py = (lat) => { const s = Math.sin((lat * Math.PI) / 180); return (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * world; };
  const left = px(x0), right = px(x1), top = py(y1), bottom = py(y0), c = document.createElement("canvas"), g = c.getContext("2d"), jobs = []; c.width = Math.round(right - left); c.height = Math.round(bottom - top);
  for (let i = Math.floor(left / 256); i * 256 < right; i++) for (let j = Math.floor(top / 256); j * 256 < bottom; j++) jobs.push(picture(`${ESRI}/tile/${zoom}/${j}/${i}?blankTile=false`, 9000).then((image) => { g.drawImage(image, Math.round(i * 256 - left), Math.round(j * 256 - top)); return 1; }, () => 0));
  const got = (await Promise.all(jobs)).reduce((n, v) => n + v, 0); if (got < jobs.length * 0.97) throw new Error("Some of the photo is missing");
  return new Promise((yes, no) => c.toBlob((blob) => (blob ? yes(URL.createObjectURL(blob)) : no(new Error("No photo"))), "image/jpeg", 0.9));
}
const photos = new Map();
/** The sharpest photo that loads, for the ground seen from above. */
export function groundPhoto(place) {
  if (place.own) return Promise.resolve(null);
  if (!photos.has(place.id)) photos.set(place.id, tiledPhoto(place).catch(() => tiledPhoto(place, 19)).then((url) => ({ url, by: "Esri World Imagery" })).catch(async () => { photos.delete(place.id); const got = await first([place.sample ? `/land/${place.id}.jpg` : photoUrl(USGS, place, 1400)]); return got && { url: got.url, by: "USGS" }; }));
  return photos.get(place.id);
}

const read = new Map();
/** Tree positions and roof colours, read from a photo taken with leaves on the trees. Trees are in feet around the centre of the place. */
export function readPhoto(place) {
  if (place.own) return Promise.resolve({ trees: [], colours: new Map() });
  if (!read.has(place.id)) read.set(place.id, (async () => {
    const got = await first(place.sample ? [`/land/${place.id}.jpg`] : [photoUrl(USGS, place, 1200), photoUrl(ESRI, place, 1000)]); if (!got) { read.delete(place.id); return { trees: [], colours: new Map() }; }
    const c = document.createElement("canvas"); c.width = got.image.width; c.height = got.image.height; const g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(got.image, 0, 0);
    const photo = { data: g.getImageData(0, 0, c.width, c.height).data, width: c.width, height: c.height, reach: place.reach }, world = inFeet(place);
    const trees = findTrees(photo, (x, z) => world.buildings.some((b) => inside(b.ring, x, z)) || world.streets.some((s) => toPath(x, z, s.path).d < s.width / 2 + 3));
    return { trees, colours: new Map(world.buildings.map((b) => [b.id, roofColour(photo, b.ring)]).filter(([, v]) => v)) };
  })());
  return read.get(place.id);
}
