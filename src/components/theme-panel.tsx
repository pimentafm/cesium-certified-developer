import { BUILDING_THEMES, type BuildingTheme } from "../osm/building-style";

/** Chooses how the OSM buildings are colored, with the legend of the choice. */
export function ThemePanel({ theme, onChange }: { theme: BuildingTheme; onChange: (theme: BuildingTheme) => void }) {
  const { rules, note } = BUILDING_THEMES[theme];
  return (
    <section>
      <h2>Surrounding buildings</h2>
      <label>
        Color by
        <select value={theme} onChange={(e) => onChange(e.target.value as BuildingTheme)}>
          {Object.entries(BUILDING_THEMES).map(([value, { label }]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>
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
