import type { Cesium3DTileset, CesiumWidget } from "@cesium/engine";
import { useCallback, useEffect, useState } from "react";
import { initialStatuses, type LayerId, type LayerStatus } from "./cesium/layer-status";
import { ALL_VISIBLE, applyVisibility } from "./cesium/layer-visibility";
import { ElementPanel } from "./components/element-panel";
import { Footer } from "./components/footer";
import { Globe } from "./components/globe";
import { HelpPanel } from "./components/help-panel";
import { LayerPanel } from "./components/layer-panel";
import { MapControls } from "./components/map-controls";
import { MeasureTool } from "./components/measure-tool";
import { NavigationPanel } from "./components/navigation-panel";
import { Sidebar } from "./components/sidebar";
import { ThemePanel } from "./components/theme-panel";
import { useBimModel } from "./components/use-bim-model";
import { useNavigation } from "./components/use-navigation";
import { useSelection } from "./components/use-selection";
import { useVehicle } from "./components/use-vehicle";
import { VehiclePanel } from "./components/vehicle-panel";
import { ViewCube } from "./components/view-cube";
import { ION_TOKEN } from "./config";
import type { MeasureKind } from "./measure/measure";
import { type BuildingTheme, styleBuildings } from "./osm/building-style";

const HAS_TOKEN = ION_TOKEN !== undefined;

export function App() {
  const [statuses, setStatuses] = useState(() => initialStatuses(HAS_TOKEN));
  const [visible, setVisible] = useState(ALL_VISIBLE);
  const [widget, setWidget] = useState<CesiumWidget | null>(null);
  const [buildings, setBuildings] = useState<Cesium3DTileset | null>(null);
  const [theme, setTheme] = useState<BuildingTheme>("default");
  const [measureKind, setMeasureKind] = useState<MeasureKind | null>(null);
  const [fatalError, setFatalError] = useState<string | null>(null);

  const onLayerStatus = useCallback((layer: LayerId, status: LayerStatus) => {
    setStatuses((current) => ({ ...current, [layer]: status }));
  }, []);

  const {
    pick,
    selectElement,
    clearElement,
    setVisible: setBimVisible,
    zoomTo: zoomToBim,
  } = useBimModel(widget, onLayerStatus);
  const { selection, clearSelection } = useSelection({
    widget,
    enabled: !measureKind,
    selectBimElement: selectElement,
    clearBimSelection: clearElement,
  });
  const navigation = useNavigation(widget, pick);
  const vehicle = useVehicle(widget, onLayerStatus);
  const stopMeasuring = useCallback(() => setMeasureKind(null), []);
  const toggleMeasure = (kind: MeasureKind) => {
    clearSelection();
    setMeasureKind(measureKind === kind ? null : kind);
  };

  const selectedBuilding = selection && "osm" in selection ? selection.osm : null;
  useEffect(() => {
    if (!widget || !buildings) return;
    styleBuildings(buildings, theme, selectedBuilding);
    widget.scene.requestRender();
  }, [widget, buildings, theme, selectedBuilding]);

  // `statuses` is a dependency because a layer that has just loaded starts out visible.
  useEffect(() => {
    if (widget) applyVisibility({ widget, buildings, vehicle, bimModel: { setVisible: setBimVisible } }, visible);
  }, [widget, buildings, vehicle, setBimVisible, statuses, visible]);

  const toggleLayer = (layer: LayerId, show: boolean) => {
    setVisible((current) => ({ ...current, [layer]: show }));
    const selectedLayer: LayerId | null = selection && ("osm" in selection ? "buildings" : "building");
    if (!show && layer === selectedLayer) clearSelection();
  };

  return (
    <main>
      <Sidebar
        panels={{
          layers: (
            <>
              <LayerPanel
                statuses={statuses}
                visible={visible}
                onToggle={toggleLayer}
                zoomTo={{ building: zoomToBim, vehicle: vehicle?.zoomTo }}
                hasToken={HAS_TOKEN}
              />
              {buildings && <ThemePanel theme={theme} onChange={setTheme} />}
            </>
          ),
          vehicle: vehicle ? (
            <VehiclePanel vehicle={vehicle} />
          ) : (
            <p>{statuses.vehicle.state === "error" ? "The truck could not be loaded." : "Loading the truck…"}</p>
          ),
          settings: <NavigationPanel settings={navigation.settings} onChange={navigation.setSettings} />,
          help: <HelpPanel />,
        }}
      />
      <div className="map">
        <Globe
          onLayerStatus={onLayerStatus}
          onFatalError={setFatalError}
          onWidgetChange={setWidget}
          onBuildingsChange={setBuildings}
        />
        {widget && <MapControls onZoom={navigation.zoom} measureKind={measureKind} onMeasure={toggleMeasure} />}
        {widget && <ViewCube widget={widget} pick={pick} />}
        {widget && measureKind && (
          <MeasureTool key={measureKind} widget={widget} pick={pick} kind={measureKind} onClose={stopMeasuring} />
        )}
        {selection && <ElementPanel element={selection} onClose={clearSelection} />}
      </div>
      <Footer widget={widget} pick={pick} />
      {fatalError && (
        <div className="fatal" role="alert">
          <h2>The globe stopped working</h2>
          <p>{fatalError}</p>
          <button type="button" className="action" onClick={() => window.location.reload()}>
            Reload
          </button>
        </div>
      )}
    </main>
  );
}
