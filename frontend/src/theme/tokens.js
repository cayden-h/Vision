/** Vision design tokens. Light, neutral, one accent. */
export const colors = {
  bg: "#f8f7f4", bgGradient: "#f8f7f4",
  cardSurface: "#ffffff", cardBorder: "rgba(0, 0, 0, 0.1)",
  panel: "#ffffff", panelBorder: "rgba(0, 0, 0, 0.1)",
  surface: "#f1f0ec", surfaceHover: "#e9e7e2",
  text: "#45433e", textDim: "#74716a", textBright: "#22211e",
  accent: "#2b62c9", accentDim: "rgba(43, 98, 201, 0.16)", accentGlow: "rgba(43, 98, 201, 0.08)", secondary: "#2b62c9",
  warn: "#a06408", warnDim: "rgba(160, 100, 8, 0.12)",
  danger: "#c23f2a", dangerDim: "rgba(194, 63, 42, 0.12)",
  success: "#23804f", successDim: "rgba(35, 128, 79, 0.12)",
  concrete: "#8a9bb0", wood: "#c4956a", steel: "#7a8ea0", glass: "#a0d2db",
  heatLow: "#2b62c9", heatMid: "#c98a1b", heatHigh: "#c23f2a",
};
export const fonts = { data: "'Geist Variable', system-ui, sans-serif", label: "'Geist Variable', system-ui, sans-serif" };
export const radii = { sm: "6px", md: "8px", lg: "12px", xl: "16px" };
export const card = { background: colors.cardSurface, border: `1px solid ${colors.cardBorder}`, borderRadius: radii.lg, padding: "16px" };
export const DISCLAIMER =
  "Vision gives early estimates for planning only. Structural, cost and financial figures are not engineering, " +
  "design or investment advice. A licensed professional engineer must review the design before construction.";
