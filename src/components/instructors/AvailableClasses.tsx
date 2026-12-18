"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import {
  OTHER_CLASSES_HEADING,
  OTHER_CLASSES_NOTE,
  bookClassPath,
  classesIndexPath,
  type PublicClassCard,
} from "@/lib/instructor-catalog";

function ClassCard({
  card,
  onSelect,
}: {
  card: PublicClassCard;
  onSelect: (card: PublicClassCard) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onSelect(card)}
      aria-haspopup="dialog"
      className="vendor-class-card group flex w-full cursor-pointer items-center justify-between gap-3 rounded-[14px] border border-[#ebe9e2] !bg-white px-4 py-3.5 text-left shadow-[0_1px_0_rgba(26,26,24,0.02)] transition-all duration-150 ease-out hover:-translate-y-px hover:border-[#c96442]/45 hover:shadow-[0_4px_12px_rgba(20,20,19,0.06)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c96442] focus-visible:ring-offset-2 sm:gap-4 sm:px-5 sm:py-4"
    >
      <span className="min-w-0 flex-1">
        <span className="vendor-class-card__title block text-[20px] font-bold leading-[1.273] text-[#1f1f1d] transition-colors duration-150 ease-out group-hover:!text-[#c96442] group-focus-visible:!text-[#c96442] md:text-[22px]">
          {card.title}
        </span>
        {card.subtitle ? (
          <span className="mt-0.5 block text-[12px] leading-[1.35] text-[#77766f] line-clamp-2 sm:overflow-hidden sm:text-ellipsis sm:whitespace-nowrap sm:text-[13px]">
            {card.subtitle}
          </span>
        ) : null}
      </span>
      <span className="flex shrink-0 items-center gap-2.5 self-center sm:gap-3">
        <span className="text-[20px] font-semibold leading-none tracking-[-0.02em] text-[#1f1f1d] sm:text-[26px]">
          {card.priceLabel}
        </span>
        <svg
          className="vendor-class-card__chevron h-4 w-4 shrink-0 text-[#9b9991] transition-colors duration-150 ease-out group-hover:text-[#c96442] group-focus-visible:text-[#c96442]"
          viewBox="0 0 20 20"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          aria-hidden="true"
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="M7.5 5l5 5-5 5" />
        </svg>
      </span>
    </button>
  );
}

function ClassDetailsModal({
  slug,
  card,
  acceptsBookings,
  onClose,
}: {
  slug: string;
  card: PublicClassCard;
  acceptsBookings: boolean;
  onClose: () => void;
}) {
  const titleId = useId();
  const descriptionId = useId();
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    closeButtonRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
      previouslyFocused?.focus();
    };
  }, [onClose]);

  if (typeof document === "undefined") return null;

  return createPortal(
    <div
      className="vendor-class-modal-root fixed inset-0 z-[2000] flex items-center justify-center p-4 sm:p-6"
      role="presentation"
    >
      <div
        className="vendor-class-modal-backdrop absolute inset-0 bg-[#141413]/35 backdrop-blur-[6px]"
        aria-hidden="true"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        className="vendor-class-modal-panel relative z-[2001] flex max-h-[min(560px,88vh)] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-[#ebe9e2] !bg-white shadow-[0_24px_64px_rgba(20,20,19,0.22)]"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex shrink-0 items-start justify-between gap-4 border-b border-[#ebe9e2] px-5 py-5 sm:px-7 sm:py-6">
          <div className="min-w-0 flex-1">
            <h2
              id={titleId}
              className="vendor-class-modal__title !m-0 text-[20px] font-semibold leading-[1.25] tracking-[-0.015em] text-[#1f1f1d] sm:text-[24px]"
            >
              {card.title}
            </h2>
            <p className="vendor-class-modal__price !mb-0 mt-2 text-[22px] font-semibold leading-none tracking-[-0.02em] text-[#c96442] sm:text-[26px]">
              {card.priceLabel}
            </p>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label="Close class details"
            className="vendor-class-modal__close inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full border border-transparent text-[#6f6e68] transition-colors duration-150 hover:bg-[#efeee8] hover:text-[#1f1f1d] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c96442]"
          >
            <svg
              className="h-5 w-5"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              aria-hidden="true"
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-7 sm:py-6">
          <p
            id={descriptionId}
            className={`vendor-class-modal__description !m-0 whitespace-pre-line text-[15px] leading-[1.68] sm:text-[16px] ${
              card.subtitle ? "text-[#4f4e4a]" : "italic text-[#8a8881]"
            }`}
          >
            {card.subtitle || "No additional description provided."}
          </p>
        </div>
        {acceptsBookings ? (
          <div className="flex shrink-0 items-center justify-end border-t border-[#ebe9e2] bg-[#faf9f6] px-5 py-4 sm:px-7">
            <Link
              href={bookClassPath(slug, card.key)}
              className="vendor-class-modal__cta inline-flex w-full cursor-pointer items-center justify-center rounded-xl bg-[#c96442] px-5 py-3 text-[15px] font-semibold text-white !no-underline shadow-sm transition-colors duration-150 hover:bg-[#d97757] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c96442] focus-visible:ring-offset-2 sm:w-auto"
            >
              Book Now
            </Link>
          </div>
        ) : null}
      </div>
    </div>,
    document.body
  );
}

export function AvailableClasses({
  slug,
  ccw,
  other,
  acceptsBookings = false,
}: {
  slug: string;
  ccw: PublicClassCard[];
  other: PublicClassCard[];
  acceptsBookings?: boolean;
}) {
  const [selectedCard, setSelectedCard] = useState<PublicClassCard | null>(null);
  const empty = ccw.length === 0 && other.length === 0;

  return (
    <div>
      <h3 className="!m-0 min-w-0 text-[22px] font-semibold leading-[1.15] tracking-[-0.01em] text-[#1f1f1d] sm:text-[32px] lg:text-[40px]">
        <Link
          href={classesIndexPath(slug)}
          className="!text-inherit !no-underline hover:!text-[#c96442]"
        >
          Available Classes &amp; Prices
        </Link>
      </h3>
      <div className="mt-5 flex flex-col gap-3">
        {empty ? (
          <article className="flex items-center justify-between gap-3 rounded-[14px] border border-[#ebe9e2] !bg-white px-4 py-3.5 sm:px-5 sm:py-4">
            <div>
              <h4 className="!m-0 text-[15px] font-semibold text-[#1f1f1d] sm:text-[16px]">CCW Class</h4>
              <p className="!mb-0 mt-0.5 text-[13px] text-[#77766f]">Call or email for current rates</p>
            </div>
            <p className="!m-0 shrink-0 self-center text-[20px] font-semibold text-[#1f1f1d] sm:text-[26px]">Contact</p>
          </article>
        ) : (
          ccw.map((card) => (
            <ClassCard key={card.key} card={card} onSelect={setSelectedCard} />
          ))
        )}
      </div>
      {other.length > 0 && (
        <div className="mt-8">
          <h4 className="text-[20px] font-semibold leading-[1.2] text-[#1f1f1d] sm:text-[24px]">
            {OTHER_CLASSES_HEADING}
          </h4>
          <p className="mt-1 text-[14px] leading-[1.45] text-[#77766f] sm:text-[15px]">
            {OTHER_CLASSES_NOTE}
          </p>
          <div className="mt-4 flex flex-col gap-3">
            {other.map((card) => (
              <ClassCard key={card.key} card={card} onSelect={setSelectedCard} />
            ))}
          </div>
        </div>
      )}
      {selectedCard ? (
        <ClassDetailsModal
          slug={slug}
          card={selectedCard}
          acceptsBookings={acceptsBookings}
          onClose={() => setSelectedCard(null)}
        />
      ) : null}
    </div>
  );
}
