import type { CesiumWidget } from "@cesium/engine";
import { useCallback, useEffect, useRef, useState } from "react";
import type { SurfacePicker } from "../camera/focus";
import { type CameraNavigation, DEFAULT_NAVIGATION_SETTINGS, installCameraNavigation } from "../camera/navigation";

/** Installs the camera navigation on the globe, with its settings and the zoom for buttons. */
export function useNavigation(widget: CesiumWidget | null, pick: SurfacePicker) {
  const navigationRef = useRef<CameraNavigation | null>(null);
  const [settings, setSettings] = useState(DEFAULT_NAVIGATION_SETTINGS);

  useEffect(() => {
    if (!widget) return;
    const navigation = installCameraNavigation(widget, pick, DEFAULT_NAVIGATION_SETTINGS);
    navigationRef.current = navigation;
    return () => {
      navigationRef.current = null;
      navigation.destroy();
    };
  }, [widget, pick]);

  useEffect(() => navigationRef.current?.setSettings(settings), [widget, settings]);

  const zoom = useCallback((notches: number) => navigationRef.current?.zoom(notches), []);

  return { settings, setSettings, zoom };
}
