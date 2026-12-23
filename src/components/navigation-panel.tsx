import { useEffect, useRef, useState } from "react";
import type { CesiumWidget } from "@cesium/engine";
import type { SurfacePicker } from "../camera/focus";
import {
  type CameraNavigation,
  DEFAULT_NAVIGATION_SETTINGS,
  installCameraNavigation,
  type OrbitPivot,
} from "../camera/navigation";

const PIVOT_LABELS: Record<OrbitPivot, string> = {
  cursor: "Point under the cursor",
  center: "Screen center",
  native: "Cesium default",
};

/** Installs the camera navigation and exposes its settings. */
export function NavigationPanel({ widget, pick }: { widget: CesiumWidget; pick: SurfacePicker }) {
  const navigationRef = useRef<CameraNavigation | null>(null);
  const [settings, setSettings] = useState(DEFAULT_NAVIGATION_SETTINGS);

  useEffect(() => {
    const navigation = installCameraNavigation(widget, pick, DEFAULT_NAVIGATION_SETTINGS);
    navigationRef.current = navigation;
    return () => navigation.destroy();
  }, [widget, pick]);

  useEffect(() => navigationRef.current?.setSettings(settings), [settings]);

  return (
    <section>
      <h2>Navigation</h2>
      <label>
        Orbit around
        <select
          value={settings.orbitPivot}
          onChange={(e) => setSettings({ ...settings, orbitPivot: e.target.value as OrbitPivot })}
        >
          {Object.entries(PIVOT_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <label>
        <input
          type="checkbox"
          checked={settings.stopZoomAtSurface}
          onChange={(e) => setSettings({ ...settings, stopZoomAtSurface: e.target.checked })}
        />
        Stop zoom at surfaces
      </label>
      <label>
        <input
          type="checkbox"
          checked={settings.invertOrbitY}
          onChange={(e) => setSettings({ ...settings, invertOrbitY: e.target.checked })}
        />
        Invert vertical orbit
      </label>
      <p>Drag to pan. Ctrl + drag or middle drag to orbit. Scroll to zoom.</p>
    </section>
  );
}
