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
import { sampleKnownHeights } from "../cesium/terrain-height";
import { MEASURE_COLOR, TERRAIN_MEASURE_COLOR } from "../config";
import {
  formatArea,
  formatMeters,
  isBehindGlobe,
  measureArea,
  type MeasureKind,
  measurePath,
} from "../measure/measure";
import { measureOnTerrain } from "../measure/on-terrain";
import { drawOnTerrain } from "../measure/terrain-shape";

const MIN_POINTS: Record<MeasureKind, number> = { distance: 2, area: 3 };

interface MeasureToolProps {
  widget: CesiumWidget;
  pick: SurfacePicker;
  /** Give the component a `key` with it: a new kind starts a new measure. */
  kind: MeasureKind;
  onClose: () => void;
}

/**
 * Measures the way through the clicked points, or the area inside them, on the
 * BIM model, buildings or terrain.
 *
 * The shape is SVG on top of the globe, so it stays visible when it runs through
 * a building or the BIM model. A second one is draped over the terrain.
 */
export function MeasureTool({ widget, pick, kind, onClose }: MeasureToolProps) {
  const [points, setPoints] = useState<Cartesian3[]>([]);
  const [isDone, setDone] = useState(false);
  const onTerrain = useTerrainMeasure(widget, kind, points);
  const svgRef = useRef<SVGSVGElement>(null);
  // A double-click arrives as two clicks; the second must not repeat the point.
  const lastClickRef = useRef({ x: 0, y: 0, time: -Infinity });

  const finish = useCallback(() => {
    if (points.length >= MIN_POINTS[kind]) setDone(true);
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
        finish();
        return;
      }
      const point = pick(widget, position);
      if (!point) return;
      setPoints((current) => (isDone ? [point] : [...current, point]));
      setDone(false);
    }, ScreenSpaceEventType.LEFT_CLICK);
    return () => clicks.destroy();
  }, [widget, pick, isDone, finish]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return; // Esc closed an open list
      if (event.key === "Escape") onClose();
      // On a focused control, Enter belongs to that control.
      else if (event.key === "Enter" && !(event.target as Element).closest("button, a, input, [role=option]")) finish();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose, finish]);

  useEffect(() => {
    if (points.length >= MIN_POINTS[kind]) return drawOnTerrain(widget, kind, points);
  }, [widget, kind, points]);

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
      svg.querySelectorAll("text").forEach((label, i) => {
        const at = screen[i + 1]; // the first point has no label
        label.style.display = at ? "" : "none";
        if (!at) return;
        label.setAttribute("x", String(at.x + 10));
        label.setAttribute("y", String(at.y - 10));
      });
      // A leg is left out when one of its ends is behind the camera or globe, and an area as a whole.
      const legs = screen.slice(1).map((to, i) => {
        const from = screen[i];
        return from && to ? `M${from.x} ${from.y}L${to.x} ${to.y}` : "";
      });
      const ring = screen.every((at) => at !== undefined) ? screen.map(({ x, y }) => `${x} ${y}`) : [];
      const shape = kind === "distance" ? legs.join("") : ring.length ? `M${ring.join("L")}Z` : "";
      svg.querySelector("path")!.setAttribute("d", shape);
    };
    place();
    return scene.postRender.addEventListener(place);
  }, [widget, kind, points]);

  const labels = kind === "distance" && points.length > 2 ? measurePath(points).reached.slice(1) : [];

  return (
    <>
      <svg ref={svgRef} className="measure-overlay" style={{ color: MEASURE_COLOR }} aria-hidden="true">
        <path />
        {points.map((_, i) => (
          <circle key={i} r={5} />
        ))}
        {labels.map((meters, i) => (
          <text key={i}>{formatMeters(meters)}</text>
        ))}
      </svg>
      <section className="panel floating measure-panel" aria-label="Measurement">
        <button type="button" className="close" onClick={onClose} aria-label="Stop measuring">
          <X aria-hidden size={16} />
        </button>
        <h2>{kind === "distance" ? "Measure distance" : "Measure area"}</h2>
        <div aria-live="polite">
          <Results kind={kind} points={points} onTerrain={onTerrain} />
          <p>{hint(kind, points.length, isDone)}</p>
        </div>
      </section>
    </>
  );
}

function hint(kind: MeasureKind, count: number, isDone: boolean): string {
  if (isDone) return "Click again to start over. Esc to close.";
  if (count === 0) return "Click the first point.";
  const missing = MIN_POINTS[kind] - count;
  if (missing > 0) return `Click ${missing} more point${missing > 1 ? "s" : ""}.`;
  return "Click to add points. Double-click or Enter to finish.";
}

/** Measured along the terrain: undefined while it loads, null when there is no terrain. */
type TerrainMeasure = number | null | undefined;

function useTerrainMeasure(widget: CesiumWidget, kind: MeasureKind, points: Cartesian3[]): TerrainMeasure {
  const [result, setResult] = useState<{ points: Cartesian3[]; value: number | null } | null>(null);

  useEffect(() => {
    if (points.length < MIN_POINTS[kind]) return;
    let isCurrent = true;
    const show = (value: number | null) => {
      if (isCurrent) setResult({ points, value });
    };
    measureOnTerrain(kind, points, (samples) => sampleKnownHeights(widget, samples)).then(show, (error: unknown) => {
      console.error("The terrain could not be measured", error);
      show(null);
    });
    return () => {
      isCurrent = false;
    };
  }, [widget, kind, points]);

  // A result for earlier points is out of date.
  return result?.points === points ? result.value : undefined;
}

interface ResultsProps {
  kind: MeasureKind;
  points: Cartesian3[];
  onTerrain: TerrainMeasure;
}

function Results({ kind, points, onTerrain }: ResultsProps) {
  if (points.length < MIN_POINTS[kind]) return null;
  const terrainText = (format: (value: number) => string) =>
    onTerrain === undefined ? "…" : onTerrain === null ? "No terrain data" : format(onTerrain);
  let rows: [label: string, value: string, color?: string][];
  if (kind === "area") {
    const { area, perimeter } = measureArea(points);
    rows = [
      ["Horizontal area (WGS84)", formatArea(area), MEASURE_COLOR],
      ["Area on the terrain", terrainText(formatArea), TERRAIN_MEASURE_COLOR],
      ["Perimeter", formatMeters(perimeter)],
    ];
  } else {
    const { straight, ground, height } = measurePath(points);
    rows = [
      ["Point to point", formatMeters(straight), MEASURE_COLOR],
      ["Horizontal (WGS84)", formatMeters(ground)],
      ["On the terrain", terrainText(formatMeters), TERRAIN_MEASURE_COLOR],
      ["Height difference", formatMeters(height)],
    ];
  }
  return (
    <dl>
      {rows.map(([label, value, color]) => (
        <div key={label}>
          <dt>
            {label}
            {color && <span className="line-key" style={{ background: color }} />}
          </dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
