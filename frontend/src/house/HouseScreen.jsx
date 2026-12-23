import { useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import HouseViewer from "./HouseViewer";
import StylePicker from "./StylePicker";
import { Fold } from "../ui/controls";
import NoPlan from "../project/NoPlan";
import { useSavedPlan } from "../editor/useSavedPlan";
import { useProject } from "../hooks/useProjectStore";
import { BRICK_TINTS, CABINET_COLORS, CLADDING, DOOR_COLORS, FLOOR_COLORS, FLOORING, PAINT_COLORS, ROOFING, ROOF_COLORS, STYLES, WALL_COLORS, finishesFor, withCladding } from "./finishes";
import "./house.css";

function Swatches({ label, colors, value, onChange }) {
  return <div className="swatches" role="group" aria-label={label}>{colors.map((c, i) => <button key={c} type="button" aria-label={`${label} ${i + 1}`} aria-pressed={c === value} style={{ "--c": c }} onClick={() => onChange(c)} />)}</div>;
}
function Part({ label, options, value, onChange, colors, color, onColor }) {
  return (
    <div className="part">
      {options ? <Fold label={label} value={value} onChange={onChange} options={Object.entries(options).map(([k, v]) => ({ value: k, label: v.label || v }))} /> : <div className="part-head">{label}</div>}
      <Swatches label={label} colors={colors} value={color} onChange={onColor} />
    </div>
  );
}

export default function HouseScreen() {
  const { stories, save } = useSavedPlan(), { projectName } = useProject(), navigate = useNavigate();
  const scene = useRef(null), location = useLocation();
  if (!stories) return <NoPlan />;

  const look = finishesFor(stories[0]), style = STYLES[stories[0].style] ? stories[0].style : "Ranch", commercial = style === "Workshop";
  const set = (change) => save(stories.map((s) => ({ ...s, finishes: { ...(s.finishes || {}), ...change } })));
  const setStyle = (name) => save(stories.map((s) => ({ ...s, style: name, finishes: undefined })));
  const photo = () => { const a = document.createElement("a"); a.href = scene.current.image(); a.download = `${projectName.replace(/[^\w-]+/g, "-").toLowerCase() || "home"}.jpg`; a.click(); };

  return (
    <div className="house-screen">
      <HouseViewer ref={scene} stories={stories} startWalking={!!location.state?.walk} />
      <aside className="house-look" aria-label="Materials and colors">
        {!commercial && <StylePicker value={style} onChange={setStyle} />}
        <h2>Outside</h2>
        <Part label="Walls" options={CLADDING} value={look.cladding} onChange={(cladding) => set(withCladding(look.cladding, cladding))} colors={look.cladding === "brick" ? BRICK_TINTS : WALL_COLORS} color={look.wall} onColor={(wall) => set({ wall })} />
        <Part label="Roof" options={ROOFING} value={look.roofing} onChange={(roofing) => set({ roofing })} colors={ROOF_COLORS} color={look.roof} onColor={(c) => set({ roof: c })} />
        <Part label="Front door" colors={DOOR_COLORS} color={look.door} onColor={(door) => set({ door })} />
        <h2>Inside</h2>
        <Part label="Floor" options={FLOORING} value={look.floor} onChange={(floor) => set({ floor })} colors={FLOOR_COLORS} color={look.floorColor} onColor={(floorColor) => set({ floorColor })} />
        <Part label="Paint" colors={PAINT_COLORS} color={look.paint} onColor={(paint) => set({ paint })} />
        <Part label="Cabinets" colors={CABINET_COLORS} color={look.cabinet} onColor={(cabinet) => set({ cabinet })} />
        <div className="house-actions"><button type="button" onClick={photo}>Save photo</button><button type="button" onClick={() => navigate("/develop")}>Edit floor plan</button></div>
      </aside>
    </div>
  );
}
