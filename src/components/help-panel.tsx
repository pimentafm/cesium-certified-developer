const REPOSITORY = "https://github.com/pimentafm/cesium-certified-developer";

const CONTROLS = [
  ["Pan", "Drag"],
  ["Orbit", "Ctrl + drag, or middle drag"],
  ["Look around", "Shift + drag"],
  ["Zoom", "Scroll, or right drag"],
  ["Inspect", "Click an element or building"],
  ["Stop measuring", "Esc"],
] as const;

export function HelpPanel() {
  return (
    <>
      <section>
        <h3>Controls</h3>
        <dl>
          {CONTROLS.map(([action, gesture]) => (
            <div key={action}>
              <dt>{action}</dt>
              <dd>{gesture}</dd>
            </div>
          ))}
        </dl>
      </section>
      <section>
        <h3>Documentation</h3>
        <ul>
          <li>
            <a href={`${REPOSITORY}/blob/main/docs/NARRATIVE.md`} target="_blank" rel="noreferrer">
              Project narrative
            </a>
          </li>
          <li>
            <a href={`${REPOSITORY}/blob/main/docs/ARCHITECTURE.md`} target="_blank" rel="noreferrer">
              Architecture
            </a>
          </li>
          <li>
            <a href={REPOSITORY} target="_blank" rel="noreferrer">
              Source code
            </a>
          </li>
        </ul>
      </section>
    </>
  );
}
