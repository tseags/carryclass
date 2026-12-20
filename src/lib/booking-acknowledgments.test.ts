import { describe, expect, it } from "vitest";
import { requiresCcwApplicationAck } from "@/lib/booking-acknowledgments";

describe("requiresCcwApplicationAck", () => {
  it("requires the acknowledgment for CCW class types", () => {
    expect(requiresCcwApplicationAck(["initial"])).toBe(true);
    expect(requiresCcwApplicationAck(["renewal"])).toBe(true);
    expect(requiresCcwApplicationAck(["add_a_gun"])).toBe(true);
  });

  it("skips the acknowledgment for other classes such as Basic Pistol", () => {
    expect(requiresCcwApplicationAck(["custom_abc12345"])).toBe(false);
    expect(requiresCcwApplicationAck(["basic_pistol"])).toBe(false);
    expect(requiresCcwApplicationAck([])).toBe(false);
  });

  it("requires the acknowledgment when a cart mixes CCW with another class", () => {
    expect(requiresCcwApplicationAck(["custom_abc12345", "initial"])).toBe(true);
  });
});
