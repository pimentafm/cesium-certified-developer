import { LAYER_LABELS, type LayerId, type LayerStatus, type LayerStatuses } from "../cesium/layer-status";

const STATE_LABELS: Record<LayerStatus["state"], string> = {
  loading: "Loading…",
  ready: "Ready",
  unavailable: "Needs ion token",
  error: "Failed",
};

export function LayerPanel({ statuses, hasToken }: { statuses: LayerStatuses; hasToken: boolean }) {
  return (
    <section>
      <ul aria-live="polite">
        {(Object.keys(LAYER_LABELS) as LayerId[]).map((id) => {
          const status = statuses[id];
          return (
            <li key={id}>
              <span>{LAYER_LABELS[id]}</span>
              <span className={`state state-${status.state}`}>{STATE_LABELS[status.state]}</span>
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
