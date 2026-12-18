import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AvailableClasses } from "@/components/instructors/AvailableClasses";
import type { PublicClassCard } from "@/lib/instructor-catalog";

const CCW_CARDS: PublicClassCard[] = [
  {
    key: "initial",
    title: "16-Hour Initial CCW Class",
    subtitle:
      "For first-time CCW applicants. Covers safety, California laws, safe handling, and live-fire range qualification.",
    priceLabel: "$250",
    priceCents: 25000,
    schedulingMode: "fixed_slot",
  },
];

const OTHER_CARDS: PublicClassCard[] = [
  {
    key: "custom_abc12345",
    title: "Defensive Pistol Fundamentals",
    subtitle:
      "Hands-on range session covering draw stroke, sight tracking, recoil management, malfunctions, and movement under instructor supervision.",
    priceLabel: "$175",
    priceCents: 17500,
    schedulingMode: "instructor_contacts",
  },
  {
    key: "custom_def67890",
    title: "Private 1-on-1 Coaching",
    subtitle: "",
    priceLabel: "$120",
    priceCents: 12000,
    schedulingMode: "instructor_contacts",
  },
];

describe("AvailableClasses", () => {
  it("opens a modal with title, price, and full description when clicking a CCW class", () => {
    render(
      <AvailableClasses slug="acme-ccw" ccw={CCW_CARDS} other={OTHER_CARDS} />
    );

    const cardButton = screen.getByRole("button", {
      name: /16-Hour Initial CCW Class/i,
    });
    expect(cardButton).toHaveClass("vendor-class-card", "cursor-pointer");

    fireEvent.click(cardButton);

    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByRole("heading", { name: "16-Hour Initial CCW Class" })).toBeInTheDocument();
    expect(within(dialog).getByText("$250")).toBeInTheDocument();
    expect(
      within(dialog).getByText(CCW_CARDS[0].subtitle)
    ).toBeInTheDocument();
    expect(document.body.style.overflow).toBe("hidden");

    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(document.body.style.overflow).toBe("");
  });

  it("opens and closes via backdrop click and close button for other classes", () => {
    render(
      <AvailableClasses slug="acme-ccw" ccw={CCW_CARDS} other={OTHER_CARDS} />
    );

    fireEvent.click(
      screen.getByRole("button", { name: /Defensive Pistol Fundamentals/i })
    );
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText("$175")).toBeInTheDocument();
    expect(within(dialog).getByText(OTHER_CARDS[0].subtitle)).toBeInTheDocument();

    const backdrop = document.querySelector(".vendor-class-modal-backdrop");
    expect(backdrop).toBeTruthy();
    fireEvent.click(backdrop!);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: /Private 1-on-1 Coaching/i })
    );
    const emptyDescDialog = screen.getByRole("dialog");
    expect(
      within(emptyDescDialog).getByText("No additional description provided.")
    ).toBeInTheDocument();

    fireEvent.click(
      within(emptyDescDialog).getByRole("button", { name: /close class details/i })
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("shows a Book Now link preselecting the class only when acceptsBookings is true", () => {
    const { rerender } = render(
      <AvailableClasses
        slug="acme-ccw"
        ccw={CCW_CARDS}
        other={OTHER_CARDS}
        acceptsBookings={false}
      />
    );

    fireEvent.click(
      screen.getByRole("button", { name: /Defensive Pistol Fundamentals/i })
    );
    expect(
      within(screen.getByRole("dialog")).queryByRole("link", { name: /book now/i })
    ).not.toBeInTheDocument();

    rerender(
      <AvailableClasses
        slug="acme-ccw"
        ccw={CCW_CARDS}
        other={OTHER_CARDS}
        acceptsBookings
      />
    );
    const bookLink = within(screen.getByRole("dialog")).getByRole("link", {
      name: /book now/i,
    });
    expect(bookLink).toHaveAttribute(
      "href",
      "/instructors/acme-ccw/book?class=custom_abc12345"
    );
  });
});
