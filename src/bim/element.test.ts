import { describe, expect, it } from "vitest";
import { parseElement } from "./element";

const v = (value: unknown) => ({ value });

describe("parseElement", () => {
  it("reads the name, class, storey and property sets", () => {
    const element = parseElement(7, {
      _category: v("IFCWALL"),
      Name: v("Wall 1"),
      ContainedInStructure: [{ Name: v("Level 2") }],
      IsDefinedBy: [
        { Name: v("Type"), Tag: v("x") }, // a type, not a property set
        {
          Name: v("Dimensions"),
          HasProperties: [
            { Name: v("Volume"), NominalValue: v(1.23456) },
            { Name: v("Comment"), NominalValue: v("") },
            { Name: v("External"), NominalValue: v(false) },
          ],
        },
      ],
    });
    expect(element).toEqual({
      localId: 7,
      name: "Wall 1",
      category: "IFCWALL",
      storey: "Level 2",
      groups: [
        {
          name: "Dimensions",
          properties: [
            { name: "Volume", value: "1.235" },
            { name: "External", value: "false" },
          ],
        },
      ],
    });
  });

  it("copes with an element that has no data", () => {
    expect(parseElement(1, {})).toEqual({
      localId: 1,
      name: "Unnamed element",
      category: "",
      storey: null,
      groups: [],
    });
  });
});
