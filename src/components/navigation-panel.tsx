import type { NavigationSettings, OrbitPivot } from "../camera/navigation";
import { Select, Switch } from "./controls";

const PIVOTS: { value: OrbitPivot; label: string }[] = [
  { value: "cursor", label: "Point under the cursor" },
  { value: "center", label: "Screen center" },
  { value: "native", label: "Cesium default" },
];

interface NavigationPanelProps {
  settings: NavigationSettings;
  onChange: (settings: NavigationSettings) => void;
}

/** Mouse navigation settings. */
export function NavigationPanel({ settings, onChange }: NavigationPanelProps) {
  return (
    <section>
      <h3>Mouse navigation</h3>
      <Select
        label="Orbit around"
        value={settings.orbitPivot}
        options={PIVOTS}
        onChange={(orbitPivot) => onChange({ ...settings, orbitPivot })}
      />
      <Switch
        label="Stop zoom at surfaces"
        checked={settings.stopZoomAtSurface}
        onChange={(stopZoomAtSurface) => onChange({ ...settings, stopZoomAtSurface })}
      />
      <Switch
        label="Invert vertical orbit"
        checked={settings.invertOrbitY}
        onChange={(invertOrbitY) => onChange({ ...settings, invertOrbitY })}
      />
    </section>
  );
}
