import { BUILDING_THEMES, type BuildingTheme } from "../osm/building-style";
import { Select } from "./controls";

const THEMES = Object.entries(BUILDING_THEMES).map(([value, { label }]) => ({ value: value as BuildingTheme, label }));

/** Chooses how the OSM buildings are colored, with the legend of the choice. */
export function ThemePanel({ theme, onChange }: { theme: BuildingTheme; onChange: (theme: BuildingTheme) => void }) {
  const { rules, note } = BUILDING_THEMES[theme];
  return (
    <section>
      <h3>Surrounding buildings</h3>
      <Select label="Color by" value={theme} options={THEMES} onChange={onChange} />
      {rules.length > 0 && (
        <ul className="legend" aria-label="Legend">
          {rules.map(({ label, color }) => (
            <li key={label}>
              <span className="swatch" style={{ background: color }} />
              {label}
            </li>
          ))}
        </ul>
      )}
      {note && <p>{note}</p>}
    </section>
  );
}
