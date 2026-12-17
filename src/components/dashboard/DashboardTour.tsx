"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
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
  arrowOffset: number;
};

type RectLike = {
  top: number;
  bottom: number;
  left: number;
  right: number;
  width: number;
  height: number;
};

const BUBBLE_WIDTH = 320;
const BUBBLE_DEFAULT_HEIGHT = 220;
const BUBBLE_GAP = 14;
const VIEWPORT_PAD = 16;
const HEADER_GAP = 12;
const DEFAULT_ARROW_OFFSET = 46;
const ARROW_EDGE_INSET = 26;

export function computeTourBubblePos(
  targetRect: RectLike | null,
  viewport: { width: number; height: number },
  headerBottom: number,
  bubbleHeight = BUBBLE_DEFAULT_HEIGHT
): BubblePos {
  const safeHeaderBottom = Math.max(0, Math.ceil(headerBottom));
  const minTop = Math.max(VIEWPORT_PAD, safeHeaderBottom + HEADER_GAP);
  const maxTop = Math.max(minTop, viewport.height - bubbleHeight - VIEWPORT_PAD);

  if (!targetRect) {
    return {
      top: Math.min(Math.max(minTop, viewport.height * 0.28), maxTop),
      left: Math.max(VIEWPORT_PAD, (viewport.width - BUBBLE_WIDTH) / 2),
      placement: "center",
      arrowOffset: DEFAULT_ARROW_OFFSET,
    };
  }

  const preferRight =
    targetRect.right + BUBBLE_GAP + BUBBLE_WIDTH + VIEWPORT_PAD < viewport.width;

  if (preferRight) {
    const targetCenterY = targetRect.top + targetRect.height / 2;
    const top = Math.min(
      Math.max(minTop, targetCenterY - DEFAULT_ARROW_OFFSET),
      maxTop
    );
    const maxArrowOffset = Math.max(ARROW_EDGE_INSET, bubbleHeight - ARROW_EDGE_INSET);
    const arrowOffset = Math.min(
      Math.max(ARROW_EDGE_INSET, targetCenterY - top),
      maxArrowOffset
    );
    return {
      top,
      left: targetRect.right + BUBBLE_GAP,
      placement: "right",
      arrowOffset,
    };
  }

  const top = Math.min(Math.max(minTop, targetRect.bottom + BUBBLE_GAP), maxTop);
  const left = Math.max(
    VIEWPORT_PAD,
    Math.min(targetRect.left, viewport.width - BUBBLE_WIDTH - VIEWPORT_PAD)
  );
  const actualWidth = Math.min(BUBBLE_WIDTH, viewport.width - VIEWPORT_PAD * 2);
  const targetCenterX = targetRect.left + targetRect.width / 2;
  const maxArrowOffset = Math.max(ARROW_EDGE_INSET, actualWidth - ARROW_EDGE_INSET);
  const arrowOffset = Math.min(
    Math.max(ARROW_EDGE_INSET, targetCenterX - left),
    maxArrowOffset
  );

  return {
    top,
    left,
    placement: "bottom",
    arrowOffset,
  };
}

function measureHeaderBottom(): number {
  const headerEl = document.querySelector<HTMLElement>(
    ".header-wrapper, [role='banner']"
  );
  if (!headerEl) return 0;
  const rect = headerEl.getBoundingClientRect();
  if (rect.height <= 0 || rect.top > 4 || rect.bottom <= 0) return 0;
  return rect.bottom;
}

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
  const bubbleRef = useRef<HTMLDivElement | null>(null);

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
    const headerBottom = measureHeaderBottom();
    const viewport = { width: window.innerWidth, height: window.innerHeight };
    const measuredHeight = bubbleRef.current?.getBoundingClientRect().height;
    const bubbleHeight =
      measuredHeight && measuredHeight > 0 ? measuredHeight : BUBBLE_DEFAULT_HEIGHT;

    if (!el || el.offsetParent === null) {
      // Target hidden (e.g. mobile sidebar) — center the bubble.
      setSpotlight(null);
      setBubble(computeTourBubblePos(null, viewport, headerBottom, bubbleHeight));
      return;
    }

    const rect = el.getBoundingClientRect();
    setSpotlight({
      top: rect.top - pad,
      left: rect.left - pad,
      width: rect.width + pad * 2,
      height: rect.height + pad * 2,
    });

    setBubble(computeTourBubblePos(rect, viewport, headerBottom, bubbleHeight));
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
        ref={bubbleRef}
        className="absolute z-10 animate-[dashTourIn_180ms_ease-out] rounded-2xl border border-[#ECE7E0] bg-white p-4 shadow-[0_12px_40px_-12px_rgba(31,27,22,0.35)]"
        style={bubbleStyle}
      >
        {bubble.placement === "right" && (
          <span
            className="absolute left-0 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rotate-45 border-b border-l border-[#ECE7E0] bg-white"
            style={{ top: bubble.arrowOffset }}
            aria-hidden
          />
        )}
        {bubble.placement === "bottom" && (
          <span
            className="absolute top-0 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rotate-45 border-l border-t border-[#ECE7E0] bg-white"
            style={{ left: bubble.arrowOffset }}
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
