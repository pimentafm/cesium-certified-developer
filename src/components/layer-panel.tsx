import { Locate } from "lucide-react";
import { LAYER_LABELS, type LayerId, type LayerStatus, type LayerStatuses } from "../cesium/layer-status";
import { canToggle, type LayerVisibility } from "../cesium/layer-visibility";
import { Switch } from "./controls";

const STATE_LABELS: Record<Exclude<LayerStatus["state"], "ready">, string> = {
  loading: "Loading…",
  unavailable: "Needs ion token",
  error: "Failed",
};

interface LayerPanelProps {
  statuses: LayerStatuses;
  visible: LayerVisibility;
  onToggle: (layer: LayerId, visible: boolean) => void;
  /** Layers the camera can go to. */
  zoomTo: Partial<Record<LayerId, () => void>>;
  hasToken: boolean;
}

/** State of each layer, with a switch to hide it once it is on the globe. */
export function LayerPanel({ statuses, visible, onToggle, zoomTo, hasToken }: LayerPanelProps) {
  return (
    <section>
      <ul className="layers" aria-live="polite">
        {(Object.keys(LAYER_LABELS) as LayerId[]).map((id) => {
          const status = statuses[id];
          const zoom = status.state === "ready" ? zoomTo[id] : undefined;
          return (
            <li key={id}>
              {zoom && (
                <button
                  type="button"
                  className="zoom-to"
                  aria-label={`Zoom to ${LAYER_LABELS[id]}`}
                  data-tooltip={visible[id] ? "Zoom to" : "Turn the layer on to zoom to it"}
                  disabled={!visible[id]}
                  onClick={zoom}
                >
                  <Locate aria-hidden size={16} />
                </button>
              )}
              {canToggle(id, status) ? (
                <Switch label={LAYER_LABELS[id]} checked={visible[id]} onChange={(next) => onToggle(id, next)} />
              ) : (
                <span>{LAYER_LABELS[id]}</span>
              )}
              {status.state !== "ready" && (
                <span className={`state state-${status.state}`}>{STATE_LABELS[status.state]}</span>
              )}
              {status.state === "error" && <p>{status.message}</p>}
            </li>
          );
        })}
      </ul>
      {!hasToken && (
        <p>
          Running on bundled low-resolution imagery. Set <code>VITE_CESIUM_ION_TOKEN</code> in <code>.env.local</code>{" "}
          for terrain and buildings.
        </p>
      )}
    </section>
  );
}
