/** Shared form controls. */
import { useId, useState } from "react";

export const dollars = (n) => `$${Math.round(n).toLocaleString("en-US")}`;
export const number = (n) => Math.round(n).toLocaleString("en-US");

export function Slider({ label, value, min, max, step, format, onChange, note }) {
  const fill = ((value - min) / (max - min)) * 100;
  return (
    <label className="field">
      <span className="field-head">
        <span>{label}</span>
        <output>{format(value)}</output>
      </span>
      <input
        type="range" min={min} max={max} step={step} value={value}
        aria-valuetext={format(value)} style={{ "--fill": `${fill}%` }}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      {note && <span className="note">{note}</span>}
    </label>
  );
}

export function Segmented({ label, options, value, onChange, hideLabel }) {
  return (
    <div className="field" role="group" aria-label={label}>
      {!hideLabel && <span className="field-head"><span>{label}</span></span>}
      <div className="segmented">
        {options.map((o) => (
          <button
            key={o.value} type="button" aria-pressed={o.value === value}
            data-text={o.label} onClick={() => onChange(o.value)}
          >
            <span>{o.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

export function Stepper({ label, value, min, max, onChange }) {
  return (
    <div className="stepper" role="group" aria-label={label}>
      <span>{label}</span>
      <div>
        <button type="button" aria-label={`Fewer ${label.toLowerCase()}`} disabled={value <= min} onClick={() => onChange(value - 1)}>−</button>
        <output aria-live="polite">{value}</output>
        <button type="button" aria-label={`More ${label.toLowerCase()}`} disabled={value >= max} onClick={() => onChange(value + 1)}>+</button>
      </div>
    </div>
  );
}


/** One choice that folds away. Closed, it is a single row with the current pick. Open, every option is a button. */
export function Fold({ label, value, options, onChange }) {
  const [open, setOpen] = useState(false), id = useId(), now = options.find((o) => o.value === value);
  return (
    <div className="fold" data-open={open}>
      <button type="button" className="fold-head" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
        <span>{label}</span><b>{now?.label || value}</b>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
      </button>
      <div className="fold-body" id={id}>
        <div role="group" aria-label={label}>
          {options.map((o) => <button key={o.value} type="button" aria-pressed={o.value === value} onClick={() => onChange(o.value)}>{o.icon}<span>{o.label}</span></button>)}
        </div>
      </div>
    </div>
  );
}
