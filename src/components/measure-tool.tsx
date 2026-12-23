import type { Cartesian2, Cartesian3 } from "@cesium/core";
import {
  type CesiumWidget,
  SceneTransforms,
  ScreenSpaceEventHandler,
  ScreenSpaceEventType,
} from "@cesium/engine";
import { X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { SurfacePicker } from "../camera/focus";
import {
  formatArea,
  formatMeters,
  isBehindGlobe,
  measure,
  measureArea,
  type MeasureKind,
} from "../measure/measure";

const MIN_AREA_POINTS = 3;

interface MeasureToolProps {
  widget: CesiumWidget;
  pick: SurfacePicker;
  /** Give the component a `key` with it: a new kind starts a new measure. */
  kind: MeasureKind;
  onClose: () => void;
}

/**
 * Measures the distance between two clicked points, or the area inside several,
 * on the BIM model, buildings or terrain.
 *
 * The shape is SVG on top of the globe, so it stays visible when it runs through
 * a building or the BIM model.
 */
export function MeasureTool({ widget, pick, kind, onClose }: MeasureToolProps) {
  const [points, setPoints] = useState<Cartesian3[]>([]);
  // A distance ends at its second point, an area when the user says so.
  const [isAreaDone, setAreaDone] = useState(false);
  const isDone = kind === "distance" ? points.length === 2 : isAreaDone;
  const svgRef = useRef<SVGSVGElement>(null);
  // A double-click arrives as two clicks; the second must not repeat the point.
  const lastClickRef = useRef({ x: 0, y: 0, time: -Infinity });

  const finishArea = useCallback(() => {
    if (kind === "area" && points.length >= MIN_AREA_POINTS) setAreaDone(true);
  }, [kind, points]);

  useEffect(() => {
    const clicks = new ScreenSpaceEventHandler(widget.canvas);
    clicks.setInputAction(({ position }: { position: Cartesian2 }) => {
      const { x, y } = position;
      const time = performance.now();
      const last = lastClickRef.current;
      const isRepeat = time - last.time < 500 && Math.hypot(x - last.x, y - last.y) < 5;
      lastClickRef.current = { x, y, time };
      if (isRepeat) {
        finishArea();
        return;
      }
      const point = pick(widget, position);
      if (!point) return;
      setPoints((current) => (isDone ? [point] : [...current, point]));
      setAreaDone(false);
    }, ScreenSpaceEventType.LEFT_CLICK);
    return () => clicks.destroy();
  }, [widget, pick, isDone, finishArea]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return; // Esc closed an open list
      if (event.key === "Escape") onClose();
      // On a focused control, Enter belongs to that control.
      else if (event.key === "Enter" && !(event.target as Element).closest("button, a, input, [role=option]")) finishArea();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose, finishArea]);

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
      // Not drawn at all when a corner is out of view behind the camera or globe.
      const corners = screen.every((at) => at !== undefined) ? screen : [];
      // With two points it is just the line between them.
      svg.querySelector("polygon")!.setAttribute("points", corners.map(({ x, y }) => `${x},${y}`).join(" "));
    };
    place();
    return scene.postRender.addEventListener(place);
  }, [widget, points]);

  return (
    <>
      <svg ref={svgRef} className="measure-overlay" aria-hidden="true">
        <polygon />
        {points.map((_, i) => (
          <circle key={i} r={5} />
        ))}
      </svg>
      <section className="panel floating measure-panel" aria-label="Measurement">
        <button type="button" className="close" onClick={onClose} aria-label="Stop measuring">
          <X aria-hidden size={16} />
        </button>
        <h2>{kind === "distance" ? "Measure distance" : "Measure area"}</h2>
        <div aria-live="polite">
          <Results kind={kind} points={points} />
          <p>{hint(kind, points.length, isDone)}</p>
        </div>
      </section>
    </>
  );
}

function hint(kind: MeasureKind, count: number, isDone: boolean): string {
  if (isDone) return "Click again to start over. Esc to close.";
  if (count === 0) return "Click the first point.";
  if (kind === "distance") return "Click the second point.";
  const missing = MIN_AREA_POINTS - count;
  if (missing > 0) return `Click ${missing} more point${missing > 1 ? "s" : ""}.`;
  return "Click to add points. Double-click or Enter to finish.";
}

function Results({ kind, points }: { kind: MeasureKind; points: Cartesian3[] }) {
  if (points.length < (kind === "area" ? MIN_AREA_POINTS : 2)) return null;
  let rows: [string, string][];
  if (kind === "area") {
    const { area, perimeter } = measureArea(points);
    rows = [
      ["Horizontal area (WGS84)", formatArea(area)],
      ["Perimeter", formatMeters(perimeter)],
    ];
  } else {
    const { straight, ground, height } = measure(points[0]!, points[1]!);
    rows = [
      ["Straight line", formatMeters(straight)],
      ["Horizontal (WGS84)", formatMeters(ground)],
      ["Height difference", formatMeters(height)],
    ];
  }
  return (
    <dl>
      {rows.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
