import { Cartesian3 } from "@cesium/core";
import { describe, expect, it } from "vitest";
import { isLookingAt } from "./focus";

describe("isLookingAt", () => {
  const position = new Cartesian3(0, 0, 0);
  const direction = Cartesian3.UNIT_X;

  it("accepts a point on the view axis at any distance", () => {
    expect(isLookingAt(position, direction, new Cartesian3(10, 0, 0))).toBe(true);
    expect(isLookingAt(position, direction, new Cartesian3(1e6, 0, 0))).toBe(true);
  });

  it("rejects a point off the axis, behind the camera or at the camera", () => {
    expect(isLookingAt(position, direction, new Cartesian3(100, 10, 0))).toBe(false);
    expect(isLookingAt(position, direction, new Cartesian3(-10, 0, 0))).toBe(false);
    expect(isLookingAt(position, direction, position)).toBe(false);
  });
});
