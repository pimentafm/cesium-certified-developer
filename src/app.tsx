import type { Cesium3DTileset, CesiumWidget } from "@cesium/engine";
import { useCallback, useEffect, useState } from "react";
import { initialStatuses, type LayerId, type LayerStatus } from "./cesium/layer-status";
import { ElementPanel } from "./components/element-panel";
import { Globe } from "./components/globe";
import { LayerPanel } from "./components/layer-panel";
import { MeasureTool } from "./components/measure-tool";
import { NavigationPanel } from "./components/navigation-panel";
import { ThemePanel } from "./components/theme-panel";
import { useBimModel } from "./components/use-bim-model";
import { useSelection } from "./components/use-selection";
import { useVehicle } from "./components/use-vehicle";
import { VehiclePanel } from "./components/vehicle-panel";
import { ViewCube } from "./components/view-cube";
import { ION_TOKEN } from "./config";
import { type BuildingTheme, styleBuildings } from "./osm/building-style";

const HAS_TOKEN = ION_TOKEN !== undefined;

export function App() {
  const [statuses, setStatuses] = useState(() => initialStatuses(HAS_TOKEN));
  const [widget, setWidget] = useState<CesiumWidget | null>(null);
  const [buildings, setBuildings] = useState<Cesium3DTileset | null>(null);
  const [theme, setTheme] = useState<BuildingTheme>("default");
  const [isMeasuring, setMeasuring] = useState(false);
  const [fatalError, setFatalError] = useState<string | null>(null);

  const onLayerStatus = useCallback((layer: LayerId, status: LayerStatus) => {
    setStatuses((current) => ({ ...current, [layer]: status }));
  }, []);

  const { pick, selectElement, clearElement } = useBimModel(widget, onLayerStatus);
  const { selection, clearSelection } = useSelection({
    widget,
    enabled: !isMeasuring,
    selectBimElement: selectElement,
    clearBimSelection: clearElement,
  });
  const vehicle = useVehicle(widget, onLayerStatus);
  const stopMeasuring = useCallback(() => setMeasuring(false), []);

  const selectedBuilding = selection && "osm" in selection ? selection.osm : null;
  useEffect(() => {
    if (!widget || !buildings) return;
    styleBuildings(buildings, theme, selectedBuilding);
    widget.scene.requestRender();
  }, [widget, buildings, theme, selectedBuilding]);

  return (
    <main>
      <Globe
        onLayerStatus={onLayerStatus}
        onFatalError={setFatalError}
        onWidgetChange={setWidget}
        onBuildingsChange={setBuildings}
      />
      <aside className="panel">
        <h1>Cesium BIM Inspector</h1>
        <LayerPanel statuses={statuses} hasToken={HAS_TOKEN} />
        {buildings && <ThemePanel theme={theme} onChange={setTheme} />}
        {widget && (
          <section>
            <button
              type="button"
              className="action"
              aria-pressed={isMeasuring}
              onClick={() => {
                clearSelection();
                setMeasuring(!isMeasuring);
              }}
            >
              Measure distance
            </button>
          </section>
        )}
        {vehicle && <VehiclePanel vehicle={vehicle} />}
        {widget && <NavigationPanel widget={widget} pick={pick} />}
      </aside>
      {widget && <ViewCube widget={widget} pick={pick} />}
      {widget && isMeasuring && <MeasureTool widget={widget} pick={pick} onClose={stopMeasuring} />}
      {selection && <ElementPanel element={selection} onClose={clearSelection} />}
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
