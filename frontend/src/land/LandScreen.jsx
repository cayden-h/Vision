/** Puts the home on a real lot, on its real street, to look at, move and walk around. */
import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Segmented, Slider, number } from "../ui/controls";
import { bounds as storyBounds } from "../house/walls";
import { livingArea } from "../editor/planOps";
import { MovePad } from "../house/HouseViewer";
import { useSavedPlan } from "../editor/useSavedPlan";
import { useProject } from "../hooks/useProjectStore";
import { useRecord } from "../project/useRecord";
import NoPlan from "../project/NoPlan";
import { checkSpot, homeOn, inside, lotFrame, onLot, SET, shortAddress, streetFacts, area, toSegment, placed, unplaced, addressKey, lotAt, doorView } from "./shape";
import { groundPhoto, locate, lotFacts, lotIdOf, openPlace, readPhoto, SAMPLES } from "./places";
import { priceBuild } from "../project/build";
import FindLand from "./FindLand";
import Living from "./Living";
import Search from "./Search";
import { RATE } from "./areaCosts";
import "./land.css";

const HouseScene = lazy(() => import("../house/HouseScene"));
const EMPTY = { trees: [], colours: new Map() };
const clock = (h) => { const m = Math.round((h % 1) * 60), n = Math.floor(h); return `${((n + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${n < 12 ? "am" : "pm"}`; };
/** County records are in capitals. */
const fullAddress = (text) => [shortAddress(text), ...text.split(",").slice(1).map((t) => t.trim().toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase()).replace(/\bTx\b/, "TX"))].join(", ");
/** Some counties leave the city out, so it comes from the search. */
const withCity = (text, land) => (text.includes(",") || !land?.address ? fullAddress(text) : [shortAddress(text), ...land.address.split(",").slice(1).map((t) => t.trim())].join(", "));
const SPOTS = [["street", "Street"], ["along", "Down the street"], ["across", "Across the street"], ["door", "Front door"], ["inside", "Inside"], ["back", "Back yard"]];

/** Loads a street and everything read from its photo. */
function usePlace(land) {
  const [state, setState] = useState({ place: null, error: null, busy: true }), [photo, setPhoto] = useState(null), [seen, setSeen] = useState(EMPTY), key = JSON.stringify([land?.kind, land?.id, land?.lon, land?.lat, land?.width, land?.depth]);
  const [again, setAgain] = useState(0);
  useEffect(() => {
    let live = true; setState((s) => ({ ...s, busy: true, error: null }));
    openPlace(land).then((place) => { if (!live) return; setState({ place, error: null, busy: false }); setPhoto(null); setSeen(EMPTY); readPhoto(place).then((r) => live && setSeen(r)); groundPhoto(place).then((p) => live && setPhoto(p)); }, (e) => { if (live) setState((s) => ({ ...s, busy: false, error: navigator.onLine === false ? "You are offline. The two saved streets still work." : /abort|fetch|\d{3}/i.test(e.message) ? "The map records did not answer. Try again, or open a saved street." : e.message })); });
    return () => { live = false; };
  }, [key, again]); // eslint-disable-line react-hooks/exhaustive-deps
  return { ...state, photo, seen, retry: () => setAgain((n) => n + 1) };
}

const Row = ({ label, children, tone }) => <div><dt>{label}</dt><dd data-tone={tone} className={tone ? "verdict" : undefined}>{children}</dd></div>;

/** One lot, once its street is loaded. */
function OnTheLot({ place, land, stories, params, setLand, photo, seen, busy, onLeave, onFind, onPick, pickError }) {
  const [id, setId] = useState(() => land?.lot ?? null), story = stories[0];
  const chosen = lotIdOf(place, land?.lot ?? id), scene = useMemo(() => lotFrame(place, chosen), [place, chosen]);
  const facts = useMemo(() => streetFacts(scene), [scene]), here = useMemo(() => onLot(scene.lot.ring, scene.buildings), [scene]);
  const { points, front, suggested } = useMemo(() => homeOn(scene, stories, facts), [scene, stories, facts]);
  const [draft, setDraft] = useState(null), settled = useMemo(() => (land?.lot === chosen && land?.at) || suggested, [land?.at, land?.lot, chosen, suggested]), at = draft || settled;
  const [showHome, setShowHome] = useState(true), [view, setView] = useState("above"), [showPhoto, setShowPhoto] = useState(true), [hour, setHour] = useState(16), [walk, setWalk] = useState(null), [more, setMore] = useState({}), [hint, setHint] = useState(false), pad = useRef({});
  const own = !!place.own, parcel = place.parcels.find((p) => p.id === chosen);
  useEffect(() => { let live = true; setMore({}); lotFacts(place, parcel, (m) => live && setMore((was) => ({ ...was, ...m }))); return () => { live = false; }; }, [place, parcel]);
  useEffect(() => { setDraft(null); }, [chosen, settled]);
  useEffect(() => { onLeave.current = () => setWalk(null); }, [onLeave]);
  useEffect(() => { if (!walk) return undefined; setHint(true); const t = setTimeout(() => setHint(false), 6500), esc = (e) => { if (e.key === "Escape") setWalk(null); }; window.addEventListener("keydown", esc); return () => { clearTimeout(t); window.removeEventListener("keydown", esc); }; }, [!!walk]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = useCallback((change) => setLand({ lot: chosen, at: settled, ...change }, place, chosen === (change.lot ?? chosen) ? scene : null), [setLand, chosen, settled, place, scene]);
  const pick = useCallback((next) => { setId(next); setLand({ lot: next, at: null }, place, lotFrame(place, next)); }, [setLand, place]);
  // Every tree the photo shows, then what is left after the ones you cut.
  const yard = land?.yard?.lot === chosen ? land.yard : null, all = useMemo(() => seen.trees.map(([x, z, r], n) => [...scene.move([x, z]), r, n]), [seen, scene]), ours = useMemo(() => all.filter(([x, z]) => inside(scene.lot.ring, x, z)), [all, scene]);
  const stumps = useMemo(() => ours.filter((t) => (yard?.cut || []).some(([x, z]) => Math.hypot(x - seen.trees[t[3]][0], z - seen.trees[t[3]][1]) < 2)), [ours, yard, seen]), trees = useMemo(() => (showHome ? all.filter((t) => !stumps.includes(t)) : all), [all, stumps, showHome]);
  const saveYard = useCallback((change) => setLand({ yard: { cut: yard?.cut || [], fence: yard?.fence ?? true, ...change, lot: chosen } }, place, null), [setLand, yard, chosen, place]);
  const onCut = useCallback((n, cut) => { const gone = new Set(stumps.map((t) => t[3])); if (cut) gone.add(n); else gone.delete(n); saveYard({ cut: [...gone].map((k) => seen.trees[k].slice(0, 2).map((v) => Math.round(v * 10) / 10)) }); }, [stumps, seen, saveYard]);
  const replaced = useMemo(() => new Set(showHome ? here.map((b) => b.id) : []), [here, showHome]);
  const box = useMemo(() => storyBounds(stories), [stories]), cleared = useCallback((x, z) => { const [p, q] = unplaced([x, z], at); return Math.abs(p) < box.w / 2 + 4 && Math.abs(q) < box.d / 2 + 4; }, [at, box]);
  const felled = ours.filter((t) => cleared(t[0], t[1]) && !stumps.includes(t)).length, fenced = !showHome || (yard?.fence ?? true), check = useMemo(() => checkSpot(scene.lot, points, at), [scene, points, at]);
  const price = useMemo(() => priceBuild(stories, params), [stories, params]), standing = useMemo(() => here.map((b) => ({ id: b.id, size: Math.abs(area(b.ring)) })), [here]);
  const back = Math.min(...points.map((p) => { const [x, z] = placed(p, at); return Math.min(...scene.lot.front.map((i) => toSegment(x, z, scene.lot.ring[i], scene.lot.ring[(i + 1) % scene.lot.ring.length]).d)); }));
  const mine = livingArea(stories), cover = (story.rooms.reduce((n, r) => n + r.w * r.h, 0) / scene.lot.area) * 100, most = Math.max(mine, facts.homes ? facts.largest : 0);
  const empty = useMemo(() => scene.parcels.filter((p) => { const a = Math.abs(area(p.ring)); return p.id !== chosen && !p.living && a > 4500 && a < 60000 && /^\d/.test(p.address) && onLot(p.ring, scene.buildings).length === 0; }), [scene, chosen]);
  const turn = (by) => save({ at: { ...settled, turn: (settled.turn + by + 360) % 360 } }), settle = (z) => save({ at: { ...settled, ...z } });
  const site = useMemo(() => ({ scene, at, settled, trees, colours: seen.colours, replaced, points, fits: check.ok || !showHome, showHome, photo: photo?.url, showPhoto, reach: place.reach, hour, view, spot: walk, cleared, stumps, fenced, onCut, onMove: setDraft, onDrop: (p) => save({ at: p }), onPick: own ? null : pick, version: `${at.x},${at.z},${at.turn},${showHome},${showPhoto},${hour},${view},${trees.length},${stumps.length},${fenced},${photo?.url || ""},${chosen}` }), [scene, at, settled, trees, seen, replaced, points, check.ok, showHome, photo, showPhoto, place, hour, view, walk, cleared, stumps, fenced, onCut, save, own, pick, chosen]);
  const plan = useMemo(() => ({ stories }), [stories]), over = check.short;
  const problem = over.out > 0.1 ? "The home goes past the lot line" : over.front > 0.1 ? `The home is ${Math.ceil(over.front)} ft too close to the street` : `The home is ${Math.ceil(over.side)} ft too close to the lot line`, bestShort = useMemo(() => checkSpot(scene.lot, points, suggested), [scene, points, suggested]), canFit = check.ok || bestShort.ok, by = Math.ceil(Math.max(bestShort.short.out, bestShort.short.front, bestShort.short.side));
  const looks = doorView(scene, at, front), auto = at.x === suggested.x && at.z === suggested.z && at.turn === suggested.turn, toStreet = looks.street ? shortAddress(looks.street) : own ? "the street" : null;
  const zoneName = more.zoning && (more.zoning.Base === "OCL" ? "Outside city limits" : more.zoning.Base), high = more.flood?.SFHA_TF === "T";

  return (
    <>
      <div className="land-view">
        <Suspense fallback={<p className="land-wait">Building the street</p>}><HouseScene plan={plan} mode={walk ? "walk" : "orbit"} site={site} pad={pad} label={`Your home at ${shortAddress(scene.lot.address)}. Drag the home to move it.`} /></Suspense>
        {busy && <p className="land-busy" role="status">Loading the street</p>}
        {walk ? (
          <>
            <div className="land-top"><div className="land-spots" role="group" aria-label="Go to">{SPOTS.filter(([k]) => showHome || !["door", "inside"].includes(k)).map(([k, label]) => <button key={k} type="button" aria-pressed={walk.name === k} onClick={() => setWalk({ name: k })}>{label}</button>)}</div><button type="button" className="land-leave" onClick={() => setWalk(null)}>Stop walking</button></div>
            <div className="walk-left">{hint && <p className="walk-hint">Drag to look around. Move with W A S D, the arrow keys, these buttons, or click the ground.</p>}<MovePad pad={pad} /></div>
          </>
        ) : (
          <div className="land-top"><Segmented hideLabel label="View" value={view} onChange={setView} options={[{ value: "above", label: "Above" }, { value: "street", label: "Street" }, { value: "back", label: "Back" }, { value: "plan", label: "Straight down" }]} /><button type="button" className="land-walk" onClick={() => setWalk({ name: "street" })}>Walk the street</button><button type="button" className="land-find" onClick={onFind}>Find land</button></div>
        )}
        <div className="land-tools">
          <Segmented hideLabel label="Before and after" value={showHome} onChange={setShowHome} options={[{ value: false, label: "Today" }, { value: true, label: "With your home" }]} />
          <label className="land-sun"><span>Sun at <output>{clock(hour)}</output></span><input type="range" min={7.5} max={19.5} step={0.25} value={hour} aria-valuetext={clock(hour)} style={{ "--fill": `${((hour - 7.5) / 12) * 100}%` }} onChange={(e) => setHour(Number(e.target.value))} /></label>
          {!walk && photo && view !== "street" && <button type="button" className="land-photo" aria-pressed={showPhoto} onClick={() => setShowPhoto(!showPhoto)}>Aerial photo</button>}
        </div>
        {photo && showPhoto && !walk && view !== "street" && <small className="land-credit">Photo: {photo.by}</small>}
      </div>

      <aside className="land-side" aria-label="Lot">
        <Search onPick={onPick} />
        {pickError && <p className="note lot-note" role="alert">{pickError}</p>}
        <section className="lot-card">
          <h1>{own ? "Your own lot size" : shortAddress(scene.lot.address)}</h1>
          <p className="note">{own ? `${scene.lot.width} by ${scene.lot.depth} ft` : here.length ? `${parcel.living ? `${number(parcel.living)} sq ft home` : "A building is"} here now${parcel.year ? `, built ${parcel.year}` : ""}. Yours would replace it.` : "Empty lot. No building on record."}</p>
          <div className="lot-verdict" data-tone={check.ok ? "good" : "bad"} role="status">
            <strong>{check.ok ? "Your home fits" : canFit ? problem : by <= 12 ? `Your home is about ${by} ft too big for this lot` : "Your home is too big for this lot"}</strong>
            <span>{check.ok ? `It covers ${Math.round(cover)}% of the lot and keeps ${SET.front} ft clear in front and ${SET.side} ft on the other sides.` : canFit ? "Drag it, or use the best spot." : `This keeps ${SET.front} ft clear in front and ${SET.side} ft on the other sides. Make the plan a little smaller, or try another lot.`}</span>
          </div>
          <div className="lot-place" role="group" aria-label="Place the home">
            <button type="button" onClick={() => turn(15)} aria-label="Turn the home left 15 degrees">Turn left</button><button type="button" onClick={() => turn(-15)} aria-label="Turn the home right 15 degrees">Turn right</button><button type="button" onClick={() => save({ at: null })} disabled={auto}>Best spot</button>
          </div>
          <div className="lot-line"><p>{looks.ahead || (looks.street && toStreet) ? <>The front door faces <b>{toStreet || "the street"}</b>.</> : auto ? "The front door faces the side, because the home is too wide to face the street here." : "The front door faces away from the street."}</p>{!looks.ahead && !auto && <button type="button" onClick={() => save({ at: { ...settled, turn: (360 - front.turn) % 360 } })}>Face the street</button>}</div>
          <p className="note">{own ? "Drag the home to move it." : `Drag the home to move it. ${ours.length ? "Click a tree on your lot to cut it, or click any other lot to try it there." : "Click any other lot to try it there."}`}</p>
          {!place.drawn && addressKey(land?.address) && land.lot === chosen && land.landed === chosen && addressKey(land.address) !== addressKey(parcel.address) && <p className="lot-drawn">The county has no lot numbered {land.address.split(",")[0]}. This is the lot at that spot.</p>}
          {place.drawn && <p className="lot-drawn">{place.drawn === "busy" ? `${place.county.name} County’s lot records did not answer, so these lot lines are our guess.` : `${place.county.name} County doesn’t share lot lines we can use, so these are our guess.`} The buildings and streets are real. Check a survey before you buy.</p>}
        </section>

        {own && <section className="lot-sizes"><Slider label="Lot width" value={scene.lot.width} min={40} max={250} step={5} format={(v) => `${v} ft`} onChange={(width) => setLand({ ...land, width, lot: 1, at: null }, null)} /><Slider label="Lot depth" value={scene.lot.depth} min={80} max={300} step={5} format={(v) => `${v} ft`} onChange={(depth) => setLand({ ...land, depth, lot: 1, at: null }, null)} /></section>}

        <section>
          <h2>Clear the lot</h2>
          {!own && <p className="note">{!ours.length ? "The photo shows no trees on this lot." : `${ours.length} ${ours.length === 1 ? "tree" : "trees"} on this lot. ${stumps.length ? `${stumps.length} cut by you` : "None cut by you"}${felled ? `, and ${felled} must go to fit the home` : ""}.`}</p>}
          <div className="lot-clear">
            {ours.length > 0 && <><button type="button" disabled={!showHome || stumps.length + felled >= ours.length} onClick={() => saveYard({ cut: ours.map((t) => seen.trees[t[3]].slice(0, 2).map((v) => Math.round(v * 10) / 10)) })}>Cut all trees</button><button type="button" disabled={!showHome || !stumps.length} onClick={() => saveYard({ cut: [] })}>Put trees back</button></>}
            <button type="button" disabled={!showHome} onClick={() => saveYard({ fence: !(yard?.fence ?? true) })}>{yard?.fence ?? true ? "Remove fence" : "Put fence back"}</button>
          </div>
          {stumps.length + felled > 0 && <p className="note">Some cities protect large trees, even on your own lot. Ask the city before you cut one.</p>}
        </section>

        {facts.homes > 2 && <section>
          <h2>Next to the neighbors</h2>
          <dl className="lot-bars">
            {[["Your home", mine, true], [`Typical on ${shortAddress(scene.lot.street || "this street")}`, facts.living], ["Largest nearby", facts.largest]].map(([label, value, me]) => <div key={label} data-me={me || undefined}><dt>{label}</dt><dd>{number(value)} sq ft</dd><i aria-hidden="true"><b style={{ transform: `scaleX(${value / most})` }} /></i></div>)}
          </dl>
          <p className="note">{mine > facts.largest ? "Yours would be the largest home on the street, which can make its price harder to get back." : mine > facts.living * 1.25 ? "Yours is larger than most homes here." : mine < facts.living * 0.75 ? "Yours is smaller than most homes here." : "Yours is close to the size of the homes around it."}</p>
          {facts.setback && <div className="lot-line"><p>Homes here sit about <b>{facts.setback} ft</b> back from the lot line. Yours is <b>{Math.max(0, Math.round(back))} ft</b> back.</p>{Math.abs(back - facts.setback) > 3 && <button type="button" onClick={() => settle({ z: at.z - (facts.setback - back) })}>Line up</button>}</div>}
        </section>}

        <section>
          <h2>About this lot</h2>
          <dl className="lot-facts">
            <Row label="Size">{number(scene.lot.area)} sq ft</Row><Row label="Width and depth">{scene.lot.width} by {scene.lot.depth} ft</Row>
            {zoneName && <Row label="Zoning">{zoneName}</Row>}
            {more.flood && <Row label="Flood zone" tone={high ? "bad" : undefined}>{high ? `High risk (${more.flood.FLD_ZONE})` : /0\.2/.test(more.flood.ZONE_SUBTY || "") ? "Moderate" : "Low risk"}</Row>}
            {more.fall != null && <Row label="Slope">{more.fall < 1 ? "Nearly flat" : `Falls ${Math.round(more.fall)} ft`}</Row>}
            {facts.year > 0 && <Row label="Homes built around">{facts.year}</Row>}
            {!own && seen.trees.length > 0 && <Row label="Trees in the way">{felled || "None"}</Row>}
          </dl>
        </section>

        {!own && !price.commercial && <Living key={chosen} place={place} parcel={parcel} street={scene.lot.street} standing={standing} trees={stumps.length + felled} build={price.range.mid} money={{ ...(land?.money || {}), zip: land?.zip }} onMoney={(m) => setLand({ money: { ...(land?.money || {}), ...m } }, place, null)} />}

        <section>
          <h2>Try another lot</h2>
          {empty.length > 0 && <><p className="note">Empty lots close by</p><div className="chips">{empty.slice(0, 6).map((p) => <button key={p.id} type="button" onClick={() => pick(p.id)}>{shortAddress(p.address)}</button>)}</div></>}
          <div className="lot-samples">{SAMPLES.map((s) => <button key={s.id} type="button" aria-pressed={place.id === s.id} onClick={() => setLand({ kind: "sample", id: s.id, lot: null, at: null, yard: null })}><strong>{s.label}</strong><span>{s.about}</span></button>)}<button type="button" aria-pressed={own} onClick={() => setLand({ kind: "own", id: null, width: 80, depth: 130, lot: 1, at: null, yard: null }, null)}><strong>My own lot size</strong><span>Set the width and depth</span></button></div>
          <button type="button" className="find-open" onClick={onFind}><strong>Find land on the map</strong><span>Empty lots in Houston, Dallas, Austin and more</span></button>
        </section>

        <details className="lot-sources">
          <summary>What is real here</summary>
          <p>{place.drawn ? "Lot lines here are our guess, from the buildings and streets around them." : `Lot lines, addresses and values come from ${place.county?.by || "the county appraisal district"}. Values are what the county uses for tax, not sale prices.`} Building outlines and heights come from FEMA and Oak Ridge National Laboratory. Streets come from {place.county?.name === "Bexar" ? "the City of San Antonio, with its zoning" : "the U.S. Census Bureau, so they can sit a few feet off, and a short court it leaves out is our guess from the lots around it"}. Flood zones come from FEMA and slope from USGS. Trees and roof colors are read from an aerial photo, so they are close but not exact.</p>
          <p>Walls, windows, garages, drives and fences of the neighbors are drawn by us, because no public record holds them. The ground is drawn flat.</p>
          <p>The {SET.front} ft and {SET.side} ft distances are our own starting point. Your zoning sets the real ones, so check with the city before you buy.</p>
          <p>Insurance is the 2025 county average from the Texas Department of Insurance, scaled to your home’s building cost. Property tax, home values, electricity and HOA fees are Census averages for 2024. The loan rate is the Freddie Mac 30-year average on {RATE.date}. New homes and new owners often pay more tax than the average. Clearing an old home and cutting trees are our own guesses, from published price guides.</p>
          {place.saved && <p>Records read on {place.saved}.</p>}
        </details>
      </aside>
    </>
  );
}

export default function LandScreen() {
  const { stories, params, saveParams } = useSavedPlan(), { projectId } = useProject(), [record, update] = useRecord(projectId);
  if (!stories) return <NoPlan />;
  return record === undefined ? null : <Land key={projectId} stories={stories} params={params} saveParams={saveParams} record={record} update={update} />;
}

function Land({ stories, params, saveParams, record, update }) {
  const land = record?.land, { place, error, busy, photo, seen, retry } = usePlace(land), leave = useRef(null), [finding, setFinding] = useState(false), [pickError, setPickError] = useState(null);
  const setLand = useCallback((change, where, scene) => {
    const next = { ...(land || { kind: "sample", id: SAMPLES[0].id }), ...change }; if (change.kind) leave.current?.();
    const body = { land: next }; if (next.kind === "own") { delete body.land.lon; saveParams({ lot: { width: next.width, depth: next.depth } }); }
    if (scene && !where?.own) { const p = where.parcels.find((q) => q.id === next.lot), n = p.ring.length; body.location = { ...(record?.location || {}), address: withCity(scene.lot.address, next) }; body.plot = { lat: +(p.ring.reduce((t, q) => t + q[1], 0) / n).toFixed(5), lng: +(p.ring.reduce((t, q) => t + q[0], 0) / n).toFixed(5) }; if (params.lot?.width !== scene.lot.width || params.lot?.depth !== scene.lot.depth) saveParams({ lot: { width: scene.lot.width, depth: scene.lot.depth } }); }
    return update(body);
  }, [land, record, update, saveParams, params.lot]);
  const go = useCallback((p) => { setFinding(false); setPickError(null); setLand({ kind: "point", id: null, lon: p.lon, lat: p.lat, address: p.address || null, zip: p.zip || null, lot: p.lot ?? null, at: null, yard: null }); }, [setLand]);
  const pick = useCallback(async (p) => { setPickError(null); try { const at = await locate(p); if (at.exact) go(at); else setFinding({ lat: at.lat, lon: at.lon, city: at.city || p.label.split(",")[0] }); } catch (e) { setPickError(/\d{3}|fetch|abort/i.test(e.message) ? "The search did not answer. Try again in a moment." : e.message); } }, [go]);
  // A new street from the search or the map: keep the lot under the point, and save its address with the project.
  useEffect(() => {
    if (!place || busy || land?.kind !== "point" || land.at !== null) return;
    const lot = place.parcels.some((p) => p.id === land.lot) ? land.lot : lotAt(place, place.lon, place.lat, land.address), scene = lotFrame(place, lot); if (record?.location?.address !== withCity(scene.lot.address, land) || land.lot !== lot) setLand({ lot, landed: lot }, place, scene);
  }, [place, busy, land?.lot, land?.kind]); // eslint-disable-line react-hooks/exhaustive-deps
  if (finding) { const box = storyBounds(stories); return <div className="land"><FindLand from={finding.lat ? finding : { lat: place?.lat ?? 29.4252, lon: place?.lon ?? -98.4946 }} home={{ w: box.w, d: box.d }} onOpen={go} onClose={() => setFinding(false)} /></div>; }
  return (
    <div className="land">
      {place && <OnTheLot key={place.id === "own" ? "own" : place.id} place={place} land={land} stories={stories} params={params} onFind={() => setFinding({})} onPick={pick} pickError={pickError} setLand={setLand} photo={photo} seen={seen} busy={busy} onLeave={leave} />}
      {!place && busy && <p className="land-wait">Loading the street</p>}
      {error && <div className="land-error" role="alert"><p>{error}</p><div><button type="button" onClick={retry}>Try again</button><button type="button" onClick={() => setLand({ kind: "sample", id: SAMPLES[0].id, lot: null, at: null })}>Open a saved street</button></div></div>}
    </div>
  );
}
