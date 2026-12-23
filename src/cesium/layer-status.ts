export const LAYER_LABELS = {
  imagery: "Imagery",
  terrain: "Terrain",
  buildings: "OSM Buildings",
  building: "BIM model",
  vehicle: "Vehicle",
} as const;

export type LayerId = keyof typeof LAYER_LABELS;

export type LayerStatus =
  | { state: "loading" }
  | { state: "ready" }
  | { state: "unavailable" }
  | { state: "error"; message: string };

export type LayerStatuses = Record<LayerId, LayerStatus>;

export function initialStatuses(hasToken: boolean): LayerStatuses {
  const needsIon: LayerStatus = hasToken ? { state: "loading" } : { state: "unavailable" };
  return {
    imagery: { state: "loading" },
    terrain: needsIon,
    buildings: needsIon,
    building: { state: "loading" },
    vehicle: { state: "loading" },
  };
}

/** Cesium rejects with RequestErrorEvent, which is not an Error and has no message. */
export function describeError(error: unknown): string {
  if (typeof error === "object" && error !== null) {
    const { statusCode, message } = error as { statusCode?: unknown; message?: unknown };
    if (statusCode === 401 || statusCode === 403) return "Cesium ion refused the access token";
    if (statusCode === 404) return "Asset not found, or not in this ion account";
    if (typeof statusCode === "number") return `Request failed (HTTP ${statusCode})`;
    if (typeof message === "string" && message) return message;
  }
  return typeof error === "string" && error ? error : "Could not be loaded";
}
