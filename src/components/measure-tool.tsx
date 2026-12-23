import type { Cartesian2, Cartesian3 } from "@cesium/core";
import {
  type CesiumWidget,
  SceneTransforms,
  ScreenSpaceEventHandler,
  ScreenSpaceEventType,
} from "@cesium/engine";
import { useEffect, useRef, useState } from "react";
import type { SurfacePicker } from "../camera/focus";
import { formatMeters, isBehindGlobe, measure } from "../measure/measure";

interface MeasureToolProps {
  widget: CesiumWidget;
  pick: SurfacePicker;
  onClose: () => void;
}

/**
 * Measures between two clicked points, on the BIM model, buildings or terrain.
 *
 * The line is SVG on top of both canvases: a Cesium polyline would be hidden by
 * the BIM model, which is drawn over the globe.
 */
export function MeasureTool({ widget, pick, onClose }: MeasureToolProps) {
  const [points, setPoints] = useState<Cartesian3[]>([]);
  const svgRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    const clicks = new ScreenSpaceEventHandler(widget.canvas);
    clicks.setInputAction(({ position }: { position: Cartesian2 }) => {
      const point = pick(widget, position);
      if (point) setPoints((current) => (current.length === 2 ? [point] : [...current, point]));
    }, ScreenSpaceEventType.LEFT_CLICK);
    return () => clicks.destroy();
  }, [widget, pick]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  // Moves the SVG with the camera, outside React: this runs every frame.
  useEffect(() => {
    const { scene, camera } = widget;
    const place = () => {
      const svg = svgRef.current;
      if (!svg) return;
      const screen = points.map((point) =>
        isBehindGlobe(camera.positionWC, point) ? undefined : SceneTransforms.worldToWindowCoordinates(scene, point),
      );
      svg.querySelectorAll("circle").forEach((circle, i) => {
        const at = screen[i];
        circle.style.display = at ? "" : "none";
        if (!at) return;
        circle.setAttribute("cx", String(at.x));
        circle.setAttribute("cy", String(at.y));
      });
      const [from, to] = screen;
      const line = svg.querySelector("line")!;
      line.style.display = from && to ? "" : "none";
      if (!from || !to) return;
      line.setAttribute("x1", String(from.x));
      line.setAttribute("y1", String(from.y));
      line.setAttribute("x2", String(to.x));
      line.setAttribute("y2", String(to.y));
    };
    place();
    return scene.postRender.addEventListener(place);
  }, [widget, points]);

  const [from, to] = points;
  const result = from && to && measure(from, to);

  return (
    <>
      <svg ref={svgRef} className="measure-overlay" aria-hidden="true">
        <line />
        {points.map((_, i) => (
          <circle key={i} r={5} />
        ))}
      </svg>
      <section className="panel measure-panel" aria-label="Measurement">
        <button type="button" className="close" onClick={onClose} aria-label="Stop measuring">
          ×
        </button>
        <h2>Measure</h2>
        <div aria-live="polite">
          {result ? (
            <dl>
              <div>
                <dt>Straight line</dt>
                <dd>{formatMeters(result.straight)}</dd>
              </div>
              <div>
                <dt>Horizontal (WGS84)</dt>
                <dd>{formatMeters(result.ground)}</dd>
              </div>
              <div>
                <dt>Height difference</dt>
                <dd>{formatMeters(result.height)}</dd>
              </div>
            </dl>
          ) : (
            <p>{from ? "Click the second point." : "Click the first point."}</p>
          )}
        </div>
        {result && <p>Click again to start over. Esc to finish.</p>}
      </section>
    </>
  );
}
