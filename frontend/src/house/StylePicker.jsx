import { Fold } from "../ui/controls";
import { STYLES, STYLE_NAMES } from "./finishes";

const ROOF = { flat: "M3 9h26v3H3z", hip: "M10 5h12l8 7H2z", gable: "M16 2 30 12H2z" };
/** A small front view in the colors of the style. Brick has no color of its own, because its photo does. */
function StyleIcon({ name }) {
  const s = STYLES[name];
  return <svg className="style-icon" viewBox="0 0 32 24" aria-hidden="true"><path d="M5 11h22v11H5z" fill={s.cladding === "brick" ? "#ad6a52" : s.wall} /><path d={ROOF[s.roofShape]} fill={s.roof} /><path d="M14 15h4v7h-4z" fill={s.door} /><path d="M7.5 14.5h4v4h-4zM20.5 14.5h4v4h-4z" fill={s.frame === "#ffffff" ? "#9fb6c1" : s.frame} /></svg>;
}
const OPTIONS = STYLE_NAMES.map((name) => ({ value: name, label: name, icon: <StyleIcon name={name} /> }));

export default function StylePicker({ value, onChange }) { return <Fold label="Style" value={value} options={OPTIONS} onChange={onChange} />; }
