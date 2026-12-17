import { describe, expect, it, vi } from "vitest";

vi.mock("next/font/google", () => ({
  DM_Sans: () => ({ className: "font-dm-sans" }),
}));

import { computeTourBubblePos } from "./DashboardTour";

describe("computeTourBubblePos", () => {
  it("keeps step 1 (Overview) below the desktop fixed header and aligns arrow to target center", () => {
    // Desktop: 70px fixed header, Overview button at y = 90..126 (center = 108)
    const pos = computeTourBubblePos(
      { top: 90, bottom: 126, left: 12, right: 220, width: 208, height: 36 },
      { width: 1440, height: 900 },
      70,
      200
    );

    expect(pos.placement).toBe("right");
    expect(pos.top).toBe(82); // 70 + 12 header clearance, never tucked behind header
    expect(pos.left).toBe(234); // 220 + 14 gap
    expect(pos.top + pos.arrowOffset).toBe(108); // arrow points at Overview center
  });

  it("keeps step 1 below the taller tablet header (98px)", () => {
    // Tablet (<= 991px): 98px fixed header, Overview at y = 118..154 (center = 136)
    const pos = computeTourBubblePos(
      { top: 118, bottom: 154, left: 12, right: 220, width: 208, height: 36 },
      { width: 820, height: 900 },
      98,
      200
    );

    expect(pos.placement).toBe("right");
    expect(pos.top).toBe(110); // 98 + 12
    expect(pos.top + pos.arrowOffset).toBe(136);
  });

  it("aligns lower steps naturally with default arrow offset", () => {
    // Step 4 (Registrations) at y = 204..240 (center = 222)
    const pos = computeTourBubblePos(
      { top: 204, bottom: 240, left: 12, right: 220, width: 208, height: 36 },
      { width: 1440, height: 900 },
      70,
      200
    );

    expect(pos.placement).toBe("right");
    expect(pos.top).toBe(176); // 222 - 46
    expect(pos.arrowOffset).toBe(46);
  });

  it("never goes behind the header even on a very short viewport", () => {
    const pos = computeTourBubblePos(
      { top: 90, bottom: 126, left: 12, right: 220, width: 208, height: 36 },
      { width: 1440, height: 260 },
      70,
      200
    );

    expect(pos.top).toBe(82);
  });

  it("centers below the header when no target is visible (mobile)", () => {
    const pos = computeTourBubblePos(null, { width: 390, height: 300 }, 98, 200);

    expect(pos.placement).toBe("center");
    expect(pos.top).toBeGreaterThanOrEqual(110);
  });
});
