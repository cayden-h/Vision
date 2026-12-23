/** Shared form controls. */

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

