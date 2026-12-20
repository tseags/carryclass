import { fireEvent, render, screen } from "@testing-library/react";
import { useEffect } from "react";
import { describe, expect, it, vi } from "vitest";
import { APPLICATION_ACK_LABEL } from "@/lib/booking-acknowledgments";
import { BookingPaymentStep, type BookingPaymentSummary } from "./BookingPaymentStep";

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    className,
  }: {
    href: string;
    children: React.ReactNode;
    className?: string;
  }) => (
    <a href={href} className={className}>
      {children}
    </a>
  ),
}));

vi.mock("@/lib/stripe-client", () => ({
  getStripeBrowser: () => Promise.resolve({}),
}));

vi.mock("@stripe/react-stripe-js/checkout", () => ({
  CheckoutElementsProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  ExpressCheckoutElement: ({
    onReady,
  }: {
    onReady?: (event: { availablePaymentMethods: null }) => void;
  }) => {
    useEffect(() => {
      onReady?.({ availablePaymentMethods: null });
    }, [onReady]);
    return null;
  },
  PaymentElement: () => <div>Payment element</div>,
  useCheckoutElements: () => ({
    type: "success",
    checkout: {
      canConfirm: true,
      confirm: vi.fn(),
      total: { total: { amount: "$106.00" } },
    },
  }),
}));

const summary: BookingPaymentSummary = {
  classTitle: "16-Hour Initial CCW Class",
  whenLabel: "Jan 12 · 9:00 AM",
  customerName: "Ack Tester",
  customerEmail: "ack-check@example.com",
  classAmountCents: 10000,
  platformFeeCents: 600,
  passThrough: [],
  totalCents: 10600,
  refundPolicy: null,
  vendorName: "Paladin Defense Group",
};

function renderPayment(requireApplicationAck: boolean) {
  return render(
    <BookingPaymentStep
      clientSecret="cs_test"
      summary={summary}
      requireApplicationAck={requireApplicationAck}
      onBack={() => undefined}
    />
  );
}

describe("BookingPaymentStep application acknowledgment", () => {
  it("shows the CCW application acknowledgment and requires it before paying", () => {
    renderPayment(true);

    expect(screen.getByText(APPLICATION_ACK_LABEL)).toBeInTheDocument();
    const pay = screen.getByRole("button", { name: /Pay/i });
    expect(pay).toBeDisabled();

    fireEvent.click(screen.getByRole("checkbox", { name: /I agree to the/i }));
    expect(pay).toBeDisabled();

    fireEvent.click(screen.getByRole("checkbox", { name: APPLICATION_ACK_LABEL }));
    expect(pay).toBeEnabled();
  });

  it("hides the application acknowledgment for other classes", () => {
    renderPayment(false);

    expect(screen.queryByText(APPLICATION_ACK_LABEL)).not.toBeInTheDocument();
    const pay = screen.getByRole("button", { name: /Pay/i });
    expect(pay).toBeDisabled();

    fireEvent.click(screen.getByRole("checkbox", { name: /I agree to the/i }));
    expect(pay).toBeEnabled();
  });
});
