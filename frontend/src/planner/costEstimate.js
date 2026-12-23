/**
 * Early cost ranges. These are public benchmarks, not a trained model, and they
 * have not been tested against real San Antonio jobs.
 */

/**
 * Homes: final contract price per square foot, contractor-built houses finished
 * in 2025, West South Central division (TX, OK, AR, LA). Quartiles computed from
 * the Census Survey of Construction microdata. Land is not included.
 */
export const HOME_PSF = { q1: 105.3, median: 146.0, q3: 195.4 };

/**
 * Commercial: declared value per square foot, new San Antonio buildings of
 * 1,000 to 10,000 sq ft, permits issued since January 2025 (155 records).
 * Applicants declare these values, so they are not final costs.
 */
export const COMMERCIAL_PSF = { q1: 45, median: 147, q3: 401 };

const halfway = (a, b) => (a + b) / 2;

/** Our assumption: finish level picks which part of the benchmark range applies. */
export const FINISHES = {
  basic: { label: "Basic", low: HOME_PSF.q1, high: HOME_PSF.median },
  standard: {
    label: "Standard",
    low: halfway(HOME_PSF.q1, HOME_PSF.median),
    high: halfway(HOME_PSF.median, HOME_PSF.q3),
  },
  upgraded: { label: "Upgraded", low: HOME_PSF.median, high: HOME_PSF.q3 },
};
const FINISH_ORDER = ["basic", "standard", "upgraded"];

export const HOME_SIZE = { max: 4500, step: 50 };

const roundTo = (value, step) => Math.round(value / step) * step;

export function estimateHome({ sqft, finish }) {
  const { low, high } = FINISHES[finish];
  return {
    low: roundTo(sqft * low, 1000),
    mid: roundTo(sqft * halfway(low, high), 1000),
    high: roundTo(sqft * high, 1000),
  };
}

export function estimateCommercial({ sqft }) {
  return {
    low: roundTo(sqft * COMMERCIAL_PSF.q1, 5000),
    mid: roundTo(sqft * COMMERCIAL_PSF.median, 5000),
    high: roundTo(sqft * COMMERCIAL_PSF.q3, 5000),
  };
}

/** Compare a budget with a range. `tone` drives the colour. */
export function judgeBudget(budget, range) {
  if (budget >= range.high) return { tone: "good", label: "Fits your budget" };
  if (budget >= range.mid) return { tone: "good", label: "Likely fits your budget" };
  if (budget >= range.low) return { tone: "warn", label: "Tight for your budget" };
  return { tone: "bad", label: "Over your budget" };
}

/** Commercial permits span too much to say a budget fits when it lands inside the range. */
export function judgeWideRange(budget, range) {
  if (budget >= range.high) return { tone: "good", label: "Above most permits this size" };
  if (budget >= range.low) return { tone: "warn", label: "Within a wide range" };
  return { tone: "bad", label: "Below most permits this size" };
}

/** Largest size whose midpoint is inside the budget, or null if it is below `minSqft`. */
export function largestSizeFor(budget, finish, minSqft) {
  const { low, high } = FINISHES[finish];
  const raw = Math.floor(budget / halfway(low, high) / HOME_SIZE.step) * HOME_SIZE.step;
  let sqft = Math.min(raw, HOME_SIZE.max);
  while (sqft >= minSqft && estimateHome({ sqft, finish }).mid > budget) sqft -= HOME_SIZE.step;
  return sqft >= minSqft ? sqft : null;
}

/** Changes that bring the midpoint inside the budget. Each one works by itself. */
export function waysToFit({ budget, sqft, finish, minSqft }) {
  const range = estimateHome({ sqft, finish });
  if (budget >= range.mid) return [];
  const options = [];

  const smaller = largestSizeFor(budget, finish, minSqft);
  if (smaller) {
    options.push({ id: "size", label: `Build ${smaller.toLocaleString("en-US")} sq ft`, change: { sqft: smaller } });
  }

  const cheaper = FINISH_ORDER.slice(0, FINISH_ORDER.indexOf(finish)).reverse();
  const sameSize = cheaper.find((f) => estimateHome({ sqft, finish: f }).mid <= budget);
  if (sameSize) {
    options.push({ id: "finish", label: `Use ${FINISHES[sameSize].label.toLowerCase()} finishes`, change: { finish: sameSize } });
  } else if (!smaller && finish !== "basic") {
    const size = largestSizeFor(budget, "basic", minSqft);
    if (size) {
      options.push({
        id: "both",
        label: `Build ${size.toLocaleString("en-US")} sq ft with basic finishes`,
        change: { sqft: size, finish: "basic" },
      });
    }
  }

  const enough = Math.ceil(range.mid / 5000) * 5000;
  options.push({ id: "budget", label: `Raise budget to $${enough.toLocaleString("en-US")}`, change: { budget: enough } });
  return options;
}
