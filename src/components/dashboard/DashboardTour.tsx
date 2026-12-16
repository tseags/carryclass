"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useState,
  type CSSProperties,
} from "react";
import { createPortal } from "react-dom";
import {
  dashboardFont,
  DASH_BTN_PRIMARY,
  DASH_BTN_SECONDARY,
  DASH_INK,
  DASH_MUTED,
} from "./dashboard-theme";

export type DashboardTourTab =
  | "overview"
  | "listing"
  | "classes"
  | "registrations"
  | "emails"
  | "payments"
  | "settings";

type TourStep = {
  tab: DashboardTourTab;
  target: string;
  title: string;
  description: string;
};

const TOUR_STEPS: TourStep[] = [
  {
    tab: "overview",
    target: "overview",
    title: "Overview",
    description:
      "Your home base — see upcoming classes, recent registrations, and a quick snapshot of how things are going.",
  },
  {
    tab: "listing",
    target: "listing",
    title: "My Profile",
    description:
      "Edit what students see on your public page: bio, photos, counties, class types, pricing, and policies.",
  },
  {
    tab: "classes",
    target: "classes",
    title: "Classes & Schedule",
    description:
      "Add class dates, set capacity, and keep your schedule up to date so students can book the right sessions.",
  },
  {
    tab: "registrations",
    target: "registrations",
    title: "Registrations",
    description:
      "See who's booked, manage student details, and follow up on upcoming and past classes.",
  },
  {
    tab: "emails",
    target: "emails",
    title: "Emails",
    description:
      "Customize confirmation, reminder, and follow-up emails that go out to students automatically.",
  },
  {
    tab: "payments",
    target: "payments",
    title: "Payments",
    description:
      "Track payouts, checkout fees, and your Stripe connection so booking and payments stay ready to go.",
  },
];

const STORAGE_PREFIX = "cc-dashboard-tour-v1:";

function storageKey(vendorId: string) {
  return `${STORAGE_PREFIX}${vendorId}`;
}

function hasCompletedTour(vendorId: string): boolean {
  if (typeof window === "undefined") return true;
  try {
    return window.localStorage.getItem(storageKey(vendorId)) === "1";
  } catch {
    return true;
  }
}

function markTourComplete(vendorId: string) {
  try {
    window.localStorage.setItem(storageKey(vendorId), "1");
  } catch {
    // ignore quota / private mode
  }
}

type SpotlightRect = {
  top: number;
  left: number;
  width: number;
  height: number;
};

type BubblePos = {
  top: number;
  left: number;
  placement: "right" | "bottom" | "center";
};

type Props = {
  vendorId: string;
  activeTab: DashboardTourTab;
  onTabChange: (tab: DashboardTourTab) => void;
};

export function DashboardTour({ vendorId, activeTab, onTabChange }: Props) {
  const [mounted, setMounted] = useState(false);
  const [open, setOpen] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);
  const [spotlight, setSpotlight] = useState<SpotlightRect | null>(null);
  const [bubble, setBubble] = useState<BubblePos | null>(null);

  useEffect(() => {
    setMounted(true);
    if (!hasCompletedTour(vendorId)) {
      // Slight delay so the dashboard layout settles before measuring.
      const t = window.setTimeout(() => setOpen(true), 450);
      return () => window.clearTimeout(t);
    }
  }, [vendorId]);

  const step = TOUR_STEPS[stepIndex];
  const isLast = stepIndex >= TOUR_STEPS.length - 1;

  const finish = useCallback(() => {
    markTourComplete(vendorId);
    setOpen(false);
  }, [vendorId]);

  const goNext = useCallback(() => {
    if (isLast) {
      finish();
      return;
    }
    setStepIndex((i) => i + 1);
  }, [finish, isLast]);

  const goBack = useCallback(() => {
    setStepIndex((i) => Math.max(0, i - 1));
  }, []);

  // Keep the dashboard on the tab for the current step.
  useEffect(() => {
    if (!open || !step) return;
    if (activeTab !== step.tab) onTabChange(step.tab);
  }, [open, step, activeTab, onTabChange]);

  const measure = useCallback(() => {
    if (!open || !step) return;
    const el = document.querySelector<HTMLElement>(
      `[data-dashboard-tour="${step.target}"]`
    );
    const pad = 6;

    if (!el || el.offsetParent === null) {
      // Target hidden (e.g. mobile sidebar) — center the bubble.
      setSpotlight(null);
      setBubble({
        top: Math.max(96, window.innerHeight * 0.28),
        left: Math.max(16, (window.innerWidth - 320) / 2),
        placement: "center",
      });
      return;
    }

    const rect = el.getBoundingClientRect();
    setSpotlight({
      top: rect.top - pad,
      left: rect.left - pad,
      width: rect.width + pad * 2,
      height: rect.height + pad * 2,
    });

    const bubbleWidth = 320;
    const gap = 14;
    const preferRight = rect.right + gap + bubbleWidth + 16 < window.innerWidth;

    if (preferRight) {
      setBubble({
        top: Math.min(
          Math.max(16, rect.top + rect.height / 2 - 70),
          window.innerHeight - 220
        ),
        left: rect.right + gap,
        placement: "right",
      });
    } else {
      setBubble({
        top: Math.min(rect.bottom + gap, window.innerHeight - 220),
        left: Math.max(16, Math.min(rect.left, window.innerWidth - bubbleWidth - 16)),
        placement: "bottom",
      });
    }
  }, [open, step]);

  useLayoutEffect(() => {
    if (!open) return;
    measure();
    // Remeasure after tab content / sidebar subsections settle.
    const t = window.setTimeout(measure, 80);
    const onResize = () => measure();
    window.addEventListener("resize", onResize);
    window.addEventListener("scroll", onResize, true);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("scroll", onResize, true);
    };
  }, [open, measure, stepIndex, activeTab]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") finish();
      if (e.key === "ArrowRight" || e.key === "Enter") goNext();
      if (e.key === "ArrowLeft") goBack();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, finish, goNext, goBack]);

  if (!mounted || !open || !step || !bubble) return null;

  const spotlightStyle: CSSProperties | undefined = spotlight
    ? {
        top: spotlight.top,
        left: spotlight.left,
        width: spotlight.width,
        height: spotlight.height,
      }
    : undefined;

  const bubbleStyle: CSSProperties = {
    top: bubble.top,
    left: bubble.left,
    width: 320,
    maxWidth: "calc(100vw - 32px)",
  };

  return createPortal(
    <div
      className={`${dashboardFont.className} fixed inset-0 z-[80]`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="dashboard-tour-title"
      aria-describedby="dashboard-tour-desc"
    >
      {/* Dim: full wash when no target, or spotlight cutout via ring shadow */}
      {spotlight ? (
        <>
          <div className="absolute inset-0" onClick={finish} aria-hidden />
          <div
            className="pointer-events-none absolute rounded-xl ring-2 ring-white shadow-[0_0_0_9999px_rgba(31,27,22,0.45)] transition-all duration-200"
            style={spotlightStyle}
            aria-hidden
          />
        </>
      ) : (
        <div className="absolute inset-0 bg-[#1F1B16]/45" onClick={finish} aria-hidden />
      )}

      {/* Bubble */}
      <div
        className="absolute z-10 animate-[dashTourIn_180ms_ease-out] rounded-2xl border border-[#ECE7E0] bg-white p-4 shadow-[0_12px_40px_-12px_rgba(31,27,22,0.35)]"
        style={bubbleStyle}
      >
        {bubble.placement === "right" && (
          <span
            className="absolute left-0 top-10 h-3 w-3 -translate-x-1/2 rotate-45 border-b border-l border-[#ECE7E0] bg-white"
            aria-hidden
          />
        )}
        {bubble.placement === "bottom" && (
          <span
            className="absolute left-8 top-0 h-3 w-3 -translate-y-1/2 rotate-45 border-l border-t border-[#ECE7E0] bg-white"
            aria-hidden
          />
        )}

        <div className="flex items-start justify-between gap-3">
          <p className="!m-0 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#C1440E]">
            Step {stepIndex + 1} of {TOUR_STEPS.length}
          </p>
          <button
            type="button"
            onClick={finish}
            className={`shrink-0 text-xs font-medium ${DASH_MUTED} hover:!text-[#1F1B16]`}
          >
            Skip all
          </button>
        </div>

        <h2 id="dashboard-tour-title" className={`!mb-0 !mt-2 !text-base !font-semibold ${DASH_INK}`}>
          {step.title}
        </h2>
        <p id="dashboard-tour-desc" className={`!mb-0 !mt-1.5 text-sm leading-relaxed ${DASH_MUTED}`}>
          {step.description}
        </p>

        <div className="mt-4 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={goBack}
            disabled={stepIndex === 0}
            className={`${DASH_BTN_SECONDARY} !px-3 !py-1.5 text-xs disabled:invisible`}
          >
            Back
          </button>
          <button
            type="button"
            onClick={goNext}
            className={`${DASH_BTN_PRIMARY} !px-3.5 !py-1.5 text-xs`}
          >
            {isLast ? "Got it" : "Next"}
          </button>
        </div>
      </div>

      <style>{`
        @keyframes dashTourIn {
          from { opacity: 0; transform: translateY(6px); }
          to { opacity: 1; transform: translateY(0); }
        }
      `}</style>
    </div>,
    document.body
  );
}
