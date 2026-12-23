import type { CesiumWidget } from "@cesium/engine";
import { useEffect, useState } from "react";
import { describeError, type LayerId, type LayerStatus } from "../cesium/layer-status";
import { TRUCK_URL } from "../config";
import route from "../vehicle/route.json";
import { createVehicle, type Vehicle } from "../vehicle/vehicle";

/** Loads the vehicle onto its route; null until it is ready. */
export function useVehicle(
  widget: CesiumWidget | null,
  onLayerStatus: (layer: LayerId, status: LayerStatus) => void,
): Vehicle | null {
  const [vehicle, setVehicle] = useState<Vehicle | null>(null);

  useEffect(() => {
    if (!widget) return;
    const abort = new AbortController();
    let created: Vehicle | null = null;
    createVehicle(widget, TRUCK_URL, route, abort.signal).then(
      (result) => {
        created = result;
        setVehicle(result);
        onLayerStatus("vehicle", { state: "ready" });
      },
      (error: unknown) => {
        if (abort.signal.aborted) return;
        console.error("The vehicle could not be loaded", error);
        onLayerStatus("vehicle", { state: "error", message: describeError(error) });
      },
    );
    return () => {
      abort.abort();
      created?.destroy();
      setVehicle(null);
    };
  }, [widget, onLayerStatus]);

  return vehicle;
}
