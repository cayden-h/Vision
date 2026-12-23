/** The home on its lot, from the same records and the same spot as the client’s Land page. */
import { useEffect, useMemo, useState } from "react";
import { number } from "../ui/controls";
import { lotIdOf, openPlace } from "../land/places";
import { SET, area, bounds, checkSpot, doorView, homeOn, lotFrame, onLot, placed, shortAddress } from "../land/shape";
import { normaliseStory } from "../house/walls";
import { ftIn } from "./marks";

const path = (ring) => `M ${ring.map(([x, z]) => `${x.toFixed(2)} ${z.toFixed(2)}`).join(" L ")} Z`;

function Drawing({ place, land, stories }) {
  const { scene, chosen } = useMemo(() => { const id = lotIdOf(place, land?.lot); return { scene: lotFrame(place, id), chosen: id }; }, [place, land?.lot]);
  const home = useMemo(() => homeOn(scene, stories), [scene, stories]), at = (land?.lot === chosen && land?.at) || home.suggested, check = checkSpot(scene.lot, home.points, at), looks = doorView(scene, at, home.front);
  const { ring } = scene.lot, b = bounds(ring), pad = 34, here = onLot(ring, scene.buildings), story = normaliseStory(stories[0]), { cx, cy } = home.box, spot = (x, y) => placed([x - cx, cy - y], at), yard = land?.yard?.lot === chosen ? land.yard : null, s = Math.max(b.x1 - b.x0, b.z1 - b.z0) / 60;
  const rooms = story.rooms.map((r) => path([[r.x, r.y], [r.x + r.w, r.y], [r.x + r.w, r.y + r.h], [r.x, r.y + r.h]].map(([x, y]) => spot(x, y))));
  const door = story.doors.find((d) => d.isFrontDoor), doorAt = door && spot(door.x, door.y), garage = home.front.garage && placed(home.front.garage, at), n = scene.north, ln = Math.hypot(...n), up = [n[0] / ln, n[1] / ln], nx = b.x1 + pad - 6 * s, nz = b.z0 - pad + 6 * s, cover = (story.rooms.reduce((t, r) => t + r.w * r.h, 0) / scene.lot.area) * 100;
  const gap = (v) => (Number.isFinite(v) && check.short.out < 0.1 ? ftIn(v) : "Past the line"), own = !!place.own;
  return (
    <div className="sheet-lot">
      <figure>
        <svg className="plan" viewBox={`${b.x0 - pad} ${b.z0 - pad} ${b.x1 - b.x0 + pad * 2} ${b.z1 - b.z0 + pad * 2.2}`} role="img" aria-label="The home on its lot, from above">
          {scene.streets.map((q, i) => <path key={i} d={`M ${q.path.map((p) => p.map((v) => v.toFixed(1)).join(" ")).join(" L ")}`} className="sheet-street" strokeWidth={q.width} />)}
          {scene.parcels.filter((p) => p.id !== chosen).map((p, i) => <path key={i} d={path(p.ring)} className="sheet-next" />)}
          {scene.buildings.filter((q) => !here.includes(q)).map((q, i) => <path key={i} d={path(q.ring)} className="sheet-other" />)}
          <path d={path(ring)} className="sheet-line" />
          {here.map((q, i) => <path key={i} d={path(q.ring)} className="sheet-gone" />)}
          {rooms.map((d, i) => <path key={i} d={d} className="sheet-home" />)}
          {doorAt && <circle cx={doorAt[0]} cy={doorAt[1]} r={1.1 * s} className="sheet-door" />}{garage && <circle cx={garage[0]} cy={garage[1]} r={1.1 * s} className="sheet-garage" />}
          {ring.map(([x, z], i) => { const [u, v] = ring[(i + 1) % ring.length], long = Math.hypot(u - x, v - z); if (long < 14) return null; const mx = (x + u) / 2, mz = (z + v) / 2, turn = (Math.atan2(v - z, u - x) * 180) / Math.PI, flat = turn > 90 || turn <= -90 ? turn + 180 : turn, side = area(ring) > 0 ? 1 : -1, ox = ((v - z) / long) * 2.4 * s * side, oz = (-(u - x) / long) * 2.4 * s * side; return <text key={i} x={mx + ox} y={mz + oz} fontSize={1.9 * s} className="plan-size" transform={`rotate(${flat} ${mx + ox} ${mz + oz})`}>{Math.round(long)} ft</text>; })}
          {!own && <g transform={`translate(${nx} ${nz}) rotate(${(Math.atan2(up[0], -up[1]) * 180) / Math.PI})`} className="sheet-north"><path d={`M 0 ${-3 * s} L ${1.3 * s} ${2 * s} L 0 ${s} L ${-1.3 * s} ${2 * s} Z`} /><text transform={`translate(0 ${-4.6 * s}) rotate(${(-Math.atan2(up[0], -up[1]) * 180) / Math.PI})`} fontSize={2 * s} className="plan-size">N</text></g>}
        </svg>
        <figcaption className="sheet-key"><span data-key="home">Home</span><span data-key="door">Front door</span>{garage && <span data-key="garage">Garage door</span>}{here.length > 0 && <span data-key="gone">Comes down</span>}</figcaption>
      </figure>
      <dl className="sheet-facts">
        {!own && <div><dt>Lot</dt><dd>{shortAddress(scene.lot.address)}</dd></div>}
        <div><dt>Lot size</dt><dd>{scene.lot.width} by {scene.lot.depth} ft, {number(scene.lot.area)} sq ft</dd></div>
        <div><dt>Clear in front</dt><dd>{gap(check.gaps.front)}</dd></div>
        <div><dt>Clear at the closest side or back</dt><dd>{gap(check.gaps.side)}</dd></div>
        <div><dt>Fits our {SET.front} ft and {SET.side} ft starting distances</dt><dd>{check.ok ? "Yes" : "No"}</dd></div>
        <div><dt>Front door faces</dt><dd>{looks.street && !own ? shortAddress(looks.street) : looks.ahead ? "The street" : "Away from the street"}</dd></div>
        <div><dt>Lot covered</dt><dd>{Math.round(cover)}%</dd></div>
        {here.length > 0 && <div><dt>To take down</dt><dd>{here.length === 1 ? "1 building" : `${here.length} buildings`}</dd></div>}
        {yard?.cut?.length > 0 && <div><dt>Trees the client wants cut</dt><dd>{yard.cut.length}</dd></div>}
        {yard?.fence === false && <div><dt>Fence</dt><dd>Client wants it removed</dd></div>}
      </dl>
    </div>
  );
}

export default function LotPlan({ project, stories }) {
  const size = project.generate_params?.lot, land = project.land || (size ? { kind: "own", width: size.width, depth: size.depth, lot: 1, at: null } : null), key = JSON.stringify([land?.kind, land?.id, land?.lon, land?.lat, land?.width, land?.depth]), [state, setState] = useState({});
  useEffect(() => { if (!land) return undefined; let live = true; setState({}); openPlace(land).then((place) => live && setState({ place }), () => live && setState({ failed: true })); return () => { live = false; }; }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!land) return <p className="note">The client has not picked a lot yet.</p>;
  return (
    <>
      {!project.land && <p className="note">The client has not picked a lot yet. This is the lot size they planned for.</p>}
      {state.failed ? <p className="note">The map records did not answer, so the lot can not be drawn right now.</p> : state.place ? <Drawing place={state.place} land={land} stories={stories} /> : <p className="note" role="status">Loading the lot</p>}
      {state.place?.drawn && <p className="note">These lot lines are our guess. A survey sets the real ones.</p>}
    </>
  );
}
