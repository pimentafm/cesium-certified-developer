import type { CesiumWidget } from "@cesium/engine";
import { useCallback, useState } from "react";
import { initialStatuses, type LayerId, type LayerStatus } from "./cesium/layer-status";
import { ElementPanel } from "./components/element-panel";
import { Globe } from "./components/globe";
import { LayerPanel } from "./components/layer-panel";
import { NavigationPanel } from "./components/navigation-panel";
import { useBimModel } from "./components/use-bim-model";
import { ViewCube } from "./components/view-cube";
import { ION_TOKEN } from "./config";

const HAS_TOKEN = ION_TOKEN !== undefined;

export function App() {
  const [statuses, setStatuses] = useState(() => initialStatuses(HAS_TOKEN));
  const [widget, setWidget] = useState<CesiumWidget | null>(null);
  const [fatalError, setFatalError] = useState<string | null>(null);

  const onLayerStatus = useCallback((layer: LayerId, status: LayerStatus) => {
    setStatuses((current) => ({ ...current, [layer]: status }));
  }, []);

  const { element, clearSelection, pick } = useBimModel(widget, onLayerStatus);

  return (
    <main>
      <Globe onLayerStatus={onLayerStatus} onFatalError={setFatalError} onWidgetChange={setWidget} />
      <aside className="panel">
        <h1>Cesium BIM Inspector</h1>
        <LayerPanel statuses={statuses} hasToken={HAS_TOKEN} />
        {widget && <NavigationPanel widget={widget} pick={pick} />}
      </aside>
      {widget && <ViewCube widget={widget} pick={pick} />}
      {element && <ElementPanel element={element} onClose={clearSelection} />}
      {fatalError && (
        <div className="fatal" role="alert">
          <h2>The globe stopped working</h2>
          <p>{fatalError}</p>
          <button type="button" onClick={() => window.location.reload()}>
            Reload
          </button>
        </div>
      )}
    </main>
  );
}
