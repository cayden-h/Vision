import { toDxf } from "./planOps";

export const fileName = (name, fallback) => (name || "").replace(/[^\w-]+/g, "-").replace(/^-|-$/g, "").toLowerCase() || fallback;
/** Downloads every floor as one drawing that CAD programs can open. */
export function saveDxf(stories, name) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([toDxf(stories)], { type: "application/dxf" })); a.download = `${fileName(name, "plan")}.dxf`; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
