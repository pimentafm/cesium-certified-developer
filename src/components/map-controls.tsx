import { type LucideIcon, Minus, Plus, Ruler, RulerDimensionLine, SquareDashed } from "lucide-react";
import { useState } from "react";
import type { MeasureKind } from "../measure/measure";

/** Wheel notches per click: about 30% of the way to the surface. */
const ZOOM_STEP = 1.5;

const MEASURE_TOOLS: { kind: MeasureKind; label: string; icon: LucideIcon }[] = [
  { kind: "distance", label: "Measure distance", icon: RulerDimensionLine },
  { kind: "area", label: "Measure area", icon: SquareDashed },
];

interface MapControlsProps {
  onZoom: (notches: number) => void;
  measureKind: MeasureKind | null;
  onMeasure: (kind: MeasureKind) => void;
}

/** Zoom and measure buttons over the map. The measure tools stay open while one is in use. */
export function MapControls({ onZoom, measureKind, onMeasure }: MapControlsProps) {
  const [isOpen, setOpen] = useState(false);
  const showTools = isOpen || measureKind !== null;
  return (
    <div className="map-controls">
      <button type="button" aria-label="Zoom in" data-tooltip="Zoom in" onClick={() => onZoom(ZOOM_STEP)}>
        <Plus aria-hidden size={16} strokeWidth={2.5} />
      </button>
      <button type="button" aria-label="Zoom out" data-tooltip="Zoom out" onClick={() => onZoom(-ZOOM_STEP)}>
        <Minus aria-hidden size={16} strokeWidth={2.5} />
      </button>
      <hr />
      <div className="flyout-anchor">
        <button
          type="button"
          className={showTools ? "active" : undefined}
          aria-label="Measure"
          aria-expanded={showTools}
          data-tooltip={showTools ? undefined : "Measure"}
          onClick={() => {
            // Closing the tools also ends the one in use.
            if (measureKind) onMeasure(measureKind);
            setOpen(!showTools);
          }}
        >
          <Ruler aria-hidden size={16} strokeWidth={2.5} />
        </button>
        {showTools && (
          <div className="flyout" role="group" aria-label="Measure tools">
            {MEASURE_TOOLS.map(({ kind, label, icon: Icon }) => (
              <button
                key={kind}
                type="button"
                aria-label={label}
                aria-pressed={measureKind === kind}
                data-tooltip={label}
                onClick={() => {
                  setOpen(true);
                  onMeasure(kind);
                }}
              >
                <Icon aria-hidden size={16} />
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
