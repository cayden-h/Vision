/** Everything a builder needs to read the home, drawn from the client’s saved plan. */
import { Suspense, lazy, useMemo, useState } from "react";
import { number } from "../ui/controls";
import { bounds } from "../house/walls";
import { CLADDING, FLOORING, ROOFING, finishesFor } from "../house/finishes";
import { LAYERS, choiceFor } from "../project/build";
import { measure } from "../project/costs";
import SheetPlan from "./SheetPlan";
import { ftIn, inches, markOpenings, roomList } from "./marks";
import "./plans.css";

const Elevations = lazy(() => import("./Elevations"));
const LotPlan = lazy(() => import("./LotPlan"));
const SHAPES = { flat: "Flat", hip: "Hip", gable: "Gable" };
const Color = ({ value, children }) => <span className="sheet-color"><i style={{ "--c": value }} />{children}</span>;

function Finishes({ stories, params }) {
  const f = finishesFor(stories[0]), brick = f.cladding === "brick", name = stories[0].style;
  const rows = [
    ["Style", name], ["Outside walls", <Color key="w" value={brick ? "#b27560" : f.wall}>{CLADDING[f.cladding]?.label}{brick ? "" : `, ${f.wall}`}</Color>],
    ["Roof", <Color key="r" value={f.roof}>{ROOFING[f.roofing]}, {f.roof}</Color>], ["Roof shape", f.roofShape === "flat" ? "Flat" : `${SHAPES[f.roofShape]}, rises ${Math.round(f.pitch * 12)} in every 12`],
    ["Trim", <Color key="t" value={f.trim}>{f.trim}</Color>], ["Window frames", <Color key="wf" value={f.frame}>{f.frame}</Color>], ["Front door", <Color key="d" value={f.door}>{f.door}</Color>],
    ["Floors", <Color key="fl" value={f.floorColor}>{FLOORING[f.floor]}, {f.floorColor}</Color>], ["Wall paint", <Color key="p" value={f.paint}>{f.paint}</Color>], ["Cabinets", <Color key="c" value={f.cabinet}>{f.cabinet}</Color>],
    ...LAYERS.filter((l) => l.options && !l.finish).map((l) => [l.label, params?.build?.[l.id] ? choiceFor(l, stories, params)[1] : `Your choice, priced as: ${choiceFor(l, stories, params)[1]}`]),
  ];
  return <dl className="sheet-facts is-wide">{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>;
}

export default function PlanSet({ project, stories, problems = [] }) {
  const [furniture, setFurniture] = useState(true), { floors, list, markOf } = useMemo(() => markOpenings(stories), [stories]), whole = useMemo(() => bounds(floors), [floors]), rooms = useMemo(() => roomList(floors), [floors]), m = useMemo(() => measure(stories), [stories]), many = floors.length > 1;
  return (
    <div className="sheets">
      {floors.map((s, i) => (
        <section key={s.id || i}>
          <header><h2>{many ? `Floor ${i + 1}` : "Floor plan"}</h2>{i === 0 && <button type="button" className="quiet" aria-pressed={furniture} onClick={() => setFurniture(!furniture)}>{furniture ? "Hide furniture" : "Show furniture"}</button>}</header>
          <figure className="sheet"><SheetPlan story={s} whole={whole} markOf={markOf} furniture={furniture} title={many ? `Floor ${i + 1}` : "Floor plan"} /></figure>
        </section>
      ))}
      <p className="note">Sizes run between wall center lines. Marks like D1 and W1 match the list of doors and windows.</p>
      {problems.length > 0 && <section><h2>To check</h2><ul>{problems.map((p, i) => <li key={i}>{p.text}</li>)}</ul></section>}
      <section><h2>Outside views</h2><Suspense fallback={null}><Elevations stories={stories} /></Suspense></section>
      <section><h2>Doors and windows</h2>
        <div className="sheet-scroll"><table className="sheet-table"><thead><tr><th>Mark</th><th>Type</th><th>Width</th><th>Height</th><th>Sill</th><th>Count</th><th>Where</th></tr></thead>
          <tbody>{list.map((g) => <tr key={g.mark}><td><b>{g.mark}</b></td><td>{g.name}</td><td>{inches(g.width)}</td><td>{inches(g.height)}</td><td>{g.sill == null ? "" : inches(g.sill)}</td><td>{g.count}</td><td>{g.rooms.join(", ")}</td></tr>)}</tbody></table></div>
      </section>
      <section><h2>Rooms</h2>
        <div className="sheet-scroll"><table className="sheet-table"><thead><tr><th>Room</th>{many && <th>Floor</th>}<th>Width</th><th>Depth</th><th>Area</th><th>Ceiling</th></tr></thead>
          <tbody>{rooms.map((r) => <tr key={r.id}><td>{r.label}</td>{many && <td>{r.level + 1}</td>}<td>{ftIn(r.w)}</td><td>{ftIn(r.d)}</td><td>{number(r.area)} sq ft</td><td>{ftIn(r.ceiling)}</td></tr>)}</tbody></table></div>
      </section>
      <section><h2>Lot</h2><Suspense fallback={null}><LotPlan project={project} stories={stories} /></Suspense></section>
      <section><h2>Materials and colors</h2><Finishes stories={stories} params={project.generate_params} /></section>
      <section><h2>Amounts from the plan</h2>
        <dl className="sheet-facts is-wide">{[["Living area", `${number(m.living)} sq ft`], ["Slab", `${number(m.slab)} sq ft`], ["Outside edge of the slab", `${number(m.edge)} ft`], ["Outside walls, less openings", `${number(m.walls)} sq ft`], ["Roof, about", `${number(m.roof)} sq ft`], ["Walls to frame", `${number(m.wallRun)} ft`], ["Drywall, about", `${number(m.drywall)} sq ft`], ["Window glass", `${number(m.glass)} sq ft`]].map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      </section>
      <p className="note">Drawn from the client’s plan as it is now. These are concept drawings, not construction documents, and nothing here is engineered or checked against building code.</p>
    </div>
  );
}
