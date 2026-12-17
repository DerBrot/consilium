export interface Swatch {
  name: string;
  value: string;
}

/** Friendly accent colours that work on light and dark backgrounds. */
export const SWATCHES: Swatch[] = [
  { name: "Sunny", value: "#f5b83d" },
  { name: "Mint", value: "#34c38f" },
  { name: "Sky", value: "#4c9aff" },
  { name: "Lavender", value: "#8b7cf6" },
  { name: "Coral", value: "#f2706b" },
  { name: "Slate", value: "#94a3b8" },
];

export const DEFAULT_NOTE_COLOR = "#f5b83d";
export const DEFAULT_AREA_COLOR = "#4c9aff";
