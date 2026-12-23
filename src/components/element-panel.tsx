import { X } from "lucide-react";
import type { InspectedElement } from "../bim/element";

/** Properties of the selected BIM element or building. */
export function ElementPanel({ element, onClose }: { element: InspectedElement; onClose: () => void }) {
  return (
    <section className="panel floating element-panel" aria-label="Selected element">
      <button type="button" className="close" onClick={onClose} aria-label="Clear selection">
        <X aria-hidden size={16} />
      </button>
      <h2>{element.name}</h2>
      <p>
        {element.category}
        {element.storey && ` · ${element.storey}`}
      </p>
      {element.groups.map((group) => (
        <div key={group.name}>
          <h3>{group.name}</h3>
          <dl>
            {group.properties.map((property) => (
              <div key={property.name}>
                <dt>{property.name}</dt>
                <dd>{property.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      ))}
    </section>
  );
}
