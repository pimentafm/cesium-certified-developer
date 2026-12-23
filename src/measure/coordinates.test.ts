import { expect, it } from "vitest";
import { formatAltitude, formatDegrees } from "./coordinates";

it("names the hemisphere instead of using a sign", () => {
  expect(formatDegrees(-43.9812346, "E", "W")).toBe("43.981235° W");
  expect(formatDegrees(19.5, "N", "S")).toBe("19.500000° N");
});

it("rounds the altitude, without a negative zero", () => {
  expect(formatAltitude(812.6)).toBe("813 m");
  expect(formatAltitude(-0.2)).toBe("0 m");
});
