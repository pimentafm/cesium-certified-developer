import { describe, expect, it } from "vitest";
import { describeError, initialStatuses } from "./layer-status";

describe("initialStatuses", () => {
  it("marks ion layers unavailable without a token", () => {
    expect(initialStatuses(false)).toEqual({
      imagery: { state: "loading" },
      terrain: { state: "unavailable" },
      buildings: { state: "unavailable" },
      building: { state: "loading" },
      vehicle: { state: "loading" },
    });
  });

  it("loads every layer with a token", () => {
    expect(Object.values(initialStatuses(true)).every((s) => s.state === "loading")).toBe(true);
  });
});

describe("describeError", () => {
  it.each([
    [{ statusCode: 401 }, "Cesium ion refused the access token"],
    [{ statusCode: 404 }, "File or ion asset not found"],
    [{ statusCode: 503 }, "Request failed (HTTP 503)"],
    [new Error("boom"), "boom"],
    [new Error("Failed to load model\nFailed to load glTF"), "Failed to load model"],
    [{ statusCode: undefined }, "Could not be loaded"],
    [undefined, "Could not be loaded"],
  ])("describes %o", (error, expected) => {
    expect(describeError(error)).toBe(expected);
  });
});
