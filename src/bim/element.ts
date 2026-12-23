import type { ItemData } from "@thatopen/fragments";

export interface PropertyGroup {
  name: string;
  properties: { name: string; value: string }[];
}

/** What the panel shows about a selected thing. */
export interface InspectedElement {
  name: string;
  /** What it is, e.g. the IFC class IFCDOOR. */
  category: string;
  storey: string | null;
  groups: PropertyGroup[];
}

export interface BimElement extends InspectedElement {
  localId: number;
}

/** What to read for {@link parseElement}: attributes, property sets and storey. */
export const ELEMENT_DATA_CONFIG = {
  attributesDefault: true,
  relations: {
    IsDefinedBy: { attributes: true, relations: true },
    ContainedInStructure: { attributes: true, relations: false },
    // The way back from types and storeys to every other element.
    DefinesOccurrence: { attributes: false, relations: false },
    ObjectTypeOf: { attributes: false, relations: false },
  },
};

const text = (data: ItemData | undefined, key: string): string => {
  const attribute = data?.[key];
  if (!attribute || Array.isArray(attribute)) return "";
  const { value } = attribute;
  if (typeof value === "number") return String(Math.round(value * 1000) / 1000);
  return value === null || value === undefined ? "" : String(value);
};

const related = (data: ItemData, key: string): ItemData[] => {
  const items = data[key];
  return Array.isArray(items) ? items : [];
};

export function parseElement(localId: number, data: ItemData): BimElement {
  const groups = related(data, "IsDefinedBy")
    .map((set) => ({
      name: text(set, "Name"),
      properties: related(set, "HasProperties")
        .map((p) => ({ name: text(p, "Name"), value: text(p, "NominalValue") }))
        .filter((p) => p.name && p.value),
    }))
    .filter((group) => group.properties.length > 0);
  return {
    localId,
    name: text(data, "Name") || "Unnamed element",
    category: text(data, "_category"),
    storey: text(related(data, "ContainedInStructure")[0], "Name") || null,
    groups,
  };
}
