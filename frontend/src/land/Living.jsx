/** What it takes to buy the lot and build, and what it costs each month to live there. */
import { useMemo, useState } from "react";
import { Segmented, Slider, dollars, number } from "../ui/controls";
import { median, shortAddress } from "./shape";
import { areaCosts, CLEAR, monthly, RATE, TREE, zipOf } from "./areaCosts";

const near = (v, step) => dollars(Math.round(v / step) * step);
const Line = ({ label, note, children, sum }) => <div data-sum={sum || undefined}><dt>{label}{note && <small>{note}</small>}</dt><dd>{children}</dd></div>;

function Price({ value, onSave, label }) {
  const [text, setText] = useState(null), done = () => { if (text !== null) onSave(Math.min(20000000, Number(text.replace(/[^\d]/g, "")) || 0)); setText(null); };
  return <span className="price-box"><span aria-hidden="true">$</span><input inputMode="numeric" aria-label={label} placeholder="Add price" value={text ?? (value ? number(value) : "")} onChange={(e) => setText(e.target.value)} onBlur={done} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()} /></span>;
}

export default function Living({ place, parcel, street, standing, trees = 0, build, money, onMoney }) {
  const zip = zipOf(place, parcel) || money.zip, costs = useMemo(() => areaCosts(place.county?.id, zip), [place, zip]), down = money.down ?? 20, rate = money.rate ?? RATE.value, hoa = money.hoa ?? true;
  const known = standing.length ? parcel.value : parcel.land || parcel.value, price = money.lot === parcel.id && money.price != null ? money.price : known || 0, size = parcel.living || standing.reduce((n, b) => n + b.size, 0), clear = standing.length ? size * CLEAR : 0;
  const total = price + clear + trees * TREE + build, worth = (parcel.land || price) + build, bill = monthly({ total, worth, build, down, rate, hoa, costs });
  const word = (street || "").split(" ").find((w) => w.length > 2 && !/^\d/.test(w))?.toUpperCase(), values = place.parcels.filter((p) => p.id !== parcel.id && p.value > 40000 && (p.year || p.living || /^A/.test(p.code || "")) && word && p.address.toUpperCase().includes(word)).map((p) => p.value);
  return (
    <>
      <section>
        <h2>Cost to buy and build</h2>
        <dl className="live-lines">
          <Line label={standing.length ? "Buy the property" : "Buy the lot"} note={price && price === known ? "County appraised value. Asking prices differ." : price ? "Your price" : "No public value here"}><Price value={price} label={standing.length ? "Price of the property" : "Price of the lot"} onSave={(v) => onMoney({ price: v, lot: parcel.id })} /></Line>
          {clear > 0 && <Line label="Tear down the old home" note={`${number(size)} sq ft at about $${CLEAR}`}>{near(clear, 500)}</Line>}
          {trees > 0 && <Line label={trees === 1 ? "Cut 1 tree" : `Cut ${trees} trees`} note={`About ${dollars(TREE)} each, stump included`}>{dollars(trees * TREE)}</Line>}
          <Line label="Build your home" note="Middle of your estimate">{near(build, 1000)}</Line>
          <Line sum label={price ? "Total" : "Total without the land"}>{near(total, 1000)}</Line>
        </dl>
      </section>

      <section>
        <h2>Cost to live here</h2>
        <p className="live-sum"><strong>{near(bill.sum, 10)}</strong> a month</p>
        <dl className="live-lines">
          <Line label="Loan payment" note={`30 years at ${rate.toFixed(2)}%`}>{near(bill.loan, 5)}</Line>
          <Line label="Property tax" note={`Typical rate in ${costs.homeWhere}, ${((costs.tax / costs.value) * 100).toFixed(1)}% a year`}>{near(bill.tax, 5)}</Line>
          <Line label="Home insurance" note={`Average in ${costs.insuranceWhere} is ${dollars(costs.premium)} a year`}>{near(bill.insurance, 5)}</Line>
          <Line label="HOA fee" note={hoa ? `Typical in ${costs.hoaWhere}, for homes that pay one` : "None"}>{dollars(bill.hoa)}</Line>
          <Line label="Electricity" note={`Typical in ${costs.powerWhere}`}>{near(bill.power, 5)}</Line>
        </dl>
        <Slider label="Down payment" value={down} min={0} max={60} step={5} format={(v) => `${v}%, ${near((total * v) / 100, 1000)}`} onChange={(v) => onMoney({ down: v })} />
        <Slider label="Loan rate" value={rate} min={3} max={12} step={0.05} format={(v) => `${v.toFixed(2)}%`} onChange={(v) => onMoney({ rate: v })} />
        <Segmented label="Is there an HOA?" value={hoa} onChange={(v) => onMoney({ hoa: v })} options={[{ value: true, label: "Yes" }, { value: false, label: "No" }]} />
        <p className="note">No public list says which lots have an HOA. Ask the seller before you buy.</p>
      </section>

      <section>
        <h2>What homes cost nearby</h2>
        <dl className="lot-facts">
          {values.length > 2 && <><div><dt>Typical on {shortAddress(street)}</dt><dd>{near(median(values), 1000)}</dd></div><div><dt>Range on {shortAddress(street)}</dt><dd>{near(Math.min(...values), 1000)} to {near(Math.max(...values), 1000)}</dd></div></>}
          <div><dt>Typical home in {costs.homeWhere}</dt><dd>{near(costs.value, 1000)}</dd></div>
          <div><dt>Typical property tax in {costs.homeWhere}</dt><dd>{dollars(costs.tax)} a year</dd></div>
        </dl>
        {values.length > 2 && <p className="note">{total > Math.max(...values) * 1.1 ? "Your total is above every home on this street, so it can be hard to get back when you sell." : `Street values are the county’s appraised values for ${values.length} homes.`}</p>}
      </section>
    </>
  );
}
