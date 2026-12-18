"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import type { OutreachContactView } from "@/lib/outreach/contacts";
import {
  AVG_CLASS_PRICE_USD,
  formatRate,
  formatUsd,
  GMV_PROFIT_RATE,
  GMV_REVENUE_RATE,
  monthGrid,
  projectGmvPipeline,
  rate,
  shiftMonth,
  summarizeCallDays,
  type CallWindowSummary,
  type DailyCallStats,
  type OutreachOutcome,
  type OutreachReport as OutreachReportData,
} from "@/lib/outreach/report";
import {
  DISPOSITION_LABELS,
  STAGE_LABELS,
  todayKey,
  type CallDisposition,
} from "@/lib/outreach/sequence";
import { selectClass, stagePill } from "./outreach-ui";

const ANSWERED = "#2563EB";
const NO_ANSWER = "#D97706";
const INTERESTED = "#059669";
const INTERESTED_LOST = "#B45309";
const CLAIMED = "#1E3A8A";
const STILL_OPEN = "#38BDF8";
const NOT_INTERESTED = "#9CA3AF";
const DO_NOT_CONTACT = "#D6D3D1";
const CONNECTED = "#059669";
const VOICEMAIL = "#FBBF24";
const BAD_NUMBER = "#D6D3D1";

const OUTCOME_COLOR: Record<OutreachOutcome, string> = {
  no_answer: NO_ANSWER,
  in_conversation: STILL_OPEN,
  interested: INTERESTED,
  interested_lost: INTERESTED_LOST,
  not_interested: NOT_INTERESTED,
  claimed: CLAIMED,
  do_not_contact: DO_NOT_CONTACT,
};

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

interface Segment {
  key: string;
  label: string;
  count: number;
  color: string;
}

export function OutreachReport({
  report,
  contacts,
  now,
  selectedId,
  onOpenContact,
  onAvgMonthlyStudentsChange,
}: {
  report: OutreachReportData;
  contacts: OutreachContactView[];
  now: Date;
  selectedId: string | null;
  onOpenContact: (id: string) => void;
  onAvgMonthlyStudentsChange: (id: string, avgMonthlyStudents: number | null) => void;
}) {
  const today = todayKey(now);
  const [month, setMonth] = useState(() => today.slice(0, 7));
  const [selectedDay, setSelectedDay] = useState<string | null>(today);

  const byDay = useMemo(() => new Map(report.days.map((day) => [day.dayKey, day])), [report.days]);
  const grid = useMemo(() => monthGrid(month), [month]);
  const monthDays = useMemo(
    () => report.days.filter((day) => day.dayKey.startsWith(month)),
    [report.days, month]
  );
  const monthSummary = useMemo(() => summarizeCallDays(monthDays), [monthDays]);
  const gmv = useMemo(() => projectGmvPipeline(contacts), [contacts]);
  const maxCalls = monthDays.reduce((max, day) => Math.max(max, day.calls), 0);
  const selected = selectedDay ? byDay.get(selectedDay) ?? null : null;

  const answerRate = rate(report.conversations, report.contacted);
  const noAnswerRate = rate(report.noAnswer, report.contacted);
  const interestRate = rate(report.interested, report.conversations);
  const interestedLostRate = rate(report.interestedLost, report.conversations);
  const notInterestRate = rate(report.notInterested, report.conversations);
  const claimedRate = rate(report.claimed, report.conversations);

  const reached: Segment[] = [
    { key: "answered", label: "Answered", count: report.conversations, color: ANSWERED },
    { key: "no_answer", label: "No answer", count: report.noAnswer, color: NO_ANSWER },
  ];

  // Current-state breakdown (mutually exclusive). Interested KPI above is the funnel total.
  const decisions: Segment[] = [
    {
      key: "interested",
      label: "Interested now",
      count: report.outcomes.interested,
      color: INTERESTED,
    },
    { key: "claimed", label: "Claimed", count: report.claimed, color: CLAIMED },
    { key: "open", label: "Still open", count: report.inConversation, color: STILL_OPEN },
    {
      key: "interested_lost",
      label: "Interested - lost",
      count: report.interestedLost,
      color: INTERESTED_LOST,
    },
    { key: "not_interested", label: "Not interested", count: report.notInterested, color: NOT_INTERESTED },
  ];
  if (report.doNotContactTalked > 0) {
    decisions.push({
      key: "dnc",
      label: "Do not contact",
      count: report.doNotContactTalked,
      color: DO_NOT_CONTACT,
    });
  }

  const callMix: Segment[] = [
    { key: "connected", label: "Connected", count: report.callDispositions.connected, color: CONNECTED },
    { key: "no_answer", label: "No answer", count: report.callDispositions.no_answer, color: NO_ANSWER },
    { key: "voicemail", label: "Voicemail", count: report.callDispositions.voicemail, color: VOICEMAIL },
    { key: "bad_number", label: "Bad number", count: report.callDispositions.bad_number, color: BAD_NUMBER },
  ];

  function showMonth(next: string, day: string | null) {
    setMonth(next);
    setSelectedDay(day);
  }

  return (
    <div className="space-y-8">
      <Summary
        report={report}
        answerRate={answerRate}
        noAnswerRate={noAnswerRate}
        interestRate={interestRate}
        interestedLostRate={interestedLostRate}
        notInterestRate={notInterestRate}
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Kpi
          label="Contacted"
          hero={String(report.contacted)}
          detail={`of ${report.instructors} instructors`}
          accent="#C1440E"
        />
        <Kpi
          label="No answer"
          hero={formatRate(noAnswerRate)}
          detail={share(report.noAnswer, report.contacted, "contacted")}
          accent={NO_ANSWER}
        />
        <Kpi
          label="Answered"
          hero={formatRate(answerRate)}
          detail={share(report.conversations, report.contacted, "contacted")}
          accent={ANSWERED}
        />
        <Kpi
          label="Interested"
          hero={formatRate(interestRate)}
          detail={share(report.interested, report.conversations, "conversations")}
          accent={INTERESTED}
        />
        <Kpi
          label="Not interested"
          hero={formatRate(notInterestRate)}
          detail={share(report.notInterested, report.conversations, "conversations")}
          accent={NOT_INTERESTED}
        />
        <Kpi
          label="Claimed"
          hero={formatRate(claimedRate)}
          detail={share(report.claimed, report.conversations, "conversations")}
          accent={CLAIMED}
        />
      </div>

      <section className="rounded-lg border border-gray-200 bg-gray-50 p-5 sm:p-6">
        <h2 className="text-lg font-semibold text-gray-900">GMV pipeline</h2>
        <p className="mt-1 text-sm text-gray-500">
          Projection from instructors currently marked interested or claimed. Class price is the
          average of their listed initial and renewal; if neither is listed,{" "}
          {formatUsd(AVG_CLASS_PRICE_USD)}. Blank avg students uses 10/mo. Revenue is{" "}
          {Math.round(GMV_REVENUE_RATE * 100)}% of GMV; profit is {Math.round(GMV_PROFIT_RATE * 100)}
          % of GMV.
        </p>
        <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Kpi
            label="In pipeline"
            hero={String(gmv.interestedCount)}
            detail="interested + claimed"
            accent={INTERESTED}
          />
          <Kpi
            label="Students / mo"
            hero={String(gmv.monthlyStudents)}
            detail="across pipeline"
            accent="#C1440E"
          />
          <Kpi
            label="Monthly GMV"
            hero={formatUsd(gmv.monthlyGmv)}
            detail="students × avg class price"
            accent={INTERESTED}
          />
          <Kpi
            label="Annualized GMV"
            hero={formatUsd(gmv.annualizedGmv)}
            detail="monthly × 12"
            accent={CLAIMED}
          />
          <Kpi
            label="Monthly revenue"
            hero={formatUsd(gmv.monthlyRevenue)}
            detail={`${Math.round(GMV_REVENUE_RATE * 100)}% of monthly GMV`}
            accent="#C1440E"
          />
          <Kpi
            label="Annualized revenue"
            hero={formatUsd(gmv.annualizedRevenue)}
            detail={`${Math.round(GMV_REVENUE_RATE * 100)}% of annualized GMV`}
            accent="#C1440E"
          />
          <Kpi
            label="Monthly profit"
            hero={formatUsd(gmv.monthlyProfit)}
            detail={`${Math.round(GMV_PROFIT_RATE * 100)}% of monthly GMV`}
            accent={CLAIMED}
          />
          <Kpi
            label="Annualized profit"
            hero={formatUsd(gmv.annualizedProfit)}
            detail={`${Math.round(GMV_PROFIT_RATE * 100)}% of annualized GMV`}
            accent={CLAIMED}
          />
        </div>
        {gmv.instructors.length === 0 ? (
          <p className="mt-4 text-sm text-gray-600">
            No instructors currently marked interested or claimed. Move someone into the pipeline
            to start the projection.
          </p>
        ) : (
          <ul className="mt-4 divide-y divide-gray-200 overflow-hidden rounded-xl border border-gray-200 bg-white">
            {gmv.instructors.map((instructor) => (
              <li
                key={instructor.id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
              >
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenContact(instructor.id)}
                    className={`text-left font-medium hover:underline ${
                      selectedId === instructor.id ? "text-[#C1440E]" : "text-gray-900"
                    }`}
                  >
                    {instructor.displayName}
                  </button>
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-medium ${stagePill(instructor.stage)}`}
                  >
                    {STAGE_LABELS[instructor.stage]}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <ReportAvgStudentsField
                    value={instructor.avgMonthlyStudents}
                    onSave={(avgMonthlyStudents) =>
                      onAvgMonthlyStudentsChange(instructor.id, avgMonthlyStudents)
                    }
                  />
                  <span className="text-sm tabular-nums text-gray-600" title={classPriceTitle(instructor)}>
                    {formatUsd(instructor.avgClassPrice)}
                    <span className="text-gray-400"> / class</span>
                  </span>
                  <span className="text-sm tabular-nums text-gray-600">
                    {formatUsd(instructor.monthlyGmv)}
                    <span className="text-gray-400"> / mo</span>
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-lg border border-gray-200 bg-gray-50 p-5 sm:p-6">
        <h2 className="text-lg font-semibold text-gray-900">Conversions</h2>
        <p className="mt-1 text-sm text-gray-500">
          Answered means a connected call, a stage set to Called, or a reply. Changing the stage
          dropdown to Called or Called - no answer counts as a call. Voicemail counts as no answer.
          Interested in the cards above counts people still interested, plus anyone moved from
          interested to claimed or interested - lost. The bar below is where they stand right now.
        </p>
        {report.contacted === 0 ? (
          <p className="mt-6 text-sm text-gray-600">
            Log a call, send an email, or change a stage. The bars fill in as soon as you save it.
          </p>
        ) : (
          <div className="mt-6 grid gap-4 lg:grid-cols-2">
            <div className="rounded-xl border border-gray-200 bg-white p-4 sm:p-5">
              <h3 className="mb-4 text-sm font-medium text-gray-900">Of everyone you contacted</h3>
              <SplitBar segments={reached} />
            </div>
            <div className="rounded-xl border border-gray-200 bg-white p-4 sm:p-5">
              <h3 className="mb-4 text-sm font-medium text-gray-900">Of the conversations</h3>
              {report.conversations === 0 ? (
                <p className="text-sm text-gray-600">No conversations yet.</p>
              ) : (
                <SplitBar segments={decisions} />
              )}
            </div>
          </div>
        )}
      </section>

      <section className="rounded-lg border border-gray-200 bg-gray-50 p-5 sm:p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg font-semibold text-gray-900">Calls</h2>
          <p className="text-sm text-gray-500">
            {report.calls} {report.calls === 1 ? "call" : "calls"}
            {report.emails > 0 ? ` · ${report.emails} ${report.emails === 1 ? "email" : "emails"}` : ""}
          </p>
        </div>
        {report.calls === 0 ? (
          <p className="mt-3 text-sm text-gray-600">
            No calls logged yet. Logging a call from an instructor adds it here and on the calendar.
          </p>
        ) : (
          <div className="mt-4 rounded-xl border border-gray-200 bg-white p-4 sm:p-5">
            <SplitBar segments={callMix} />
          </div>
        )}
      </section>

      <section className="rounded-lg border border-gray-200 bg-gray-50 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-gray-900">Calls by day</h2>
            <p className="mt-1 text-sm text-gray-500">
              Each day is the calls you logged. The percentages are where those people stand now.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <MonthButton
              label="Previous month"
              onClick={() => showMonth(shiftMonth(month, -1), null)}
            >
              ‹
            </MonthButton>
            <p className="min-w-[9.5rem] text-center text-sm font-medium text-gray-900">
              {formatMonthLong(month)}
            </p>
            <MonthButton label="Next month" onClick={() => showMonth(shiftMonth(month, 1), null)}>
              ›
            </MonthButton>
            {month !== today.slice(0, 7) && (
              <button
                type="button"
                onClick={() => showMonth(today.slice(0, 7), today)}
                className="rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
              >
                Today
              </button>
            )}
          </div>
        </div>

        <MonthLine summary={monthSummary} />

        <div className="mt-4 w-full">
          <div className="grid w-full grid-cols-7 gap-2">
            {WEEKDAYS.map((day) => (
              <div
                key={day}
                className="px-1 pb-1 text-center text-[11px] font-medium uppercase tracking-wide text-gray-400"
              >
                {day}
              </div>
            ))}
            {grid.map((dayKey, index) =>
              dayKey ? (
                <DayCell
                  key={dayKey}
                  dayKey={dayKey}
                  stats={byDay.get(dayKey) ?? null}
                  maxCalls={maxCalls}
                  isToday={dayKey === today}
                  selected={dayKey === selectedDay}
                  onSelect={() => setSelectedDay(dayKey)}
                />
              ) : (
                <div key={`pad-${index}`} />
              )
            )}
          </div>
          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-500">
            <LegendDot color={INTERESTED} label="Interested" />
            <LegendDot color={CLAIMED} label="Claimed" />
            <LegendDot color={STILL_OPEN} label="Still open" />
            <LegendDot color={INTERESTED_LOST} label="Interested - lost" />
            <LegendDot color={NOT_INTERESTED} label="Not interested" />
            <LegendDot color={NO_ANSWER} label="No answer" />
          </div>
          <DayDetail
            dayKey={selectedDay}
            stats={selected}
            selectedId={selectedId}
            onOpenContact={onOpenContact}
          />
        </div>
      </section>
    </div>
  );
}

function Summary({
  report,
  answerRate,
  noAnswerRate,
  interestRate,
  interestedLostRate,
  notInterestRate,
}: {
  report: OutreachReportData;
  answerRate: number | null;
  noAnswerRate: number | null;
  interestRate: number | null;
  interestedLostRate: number | null;
  notInterestRate: number | null;
}) {
  if (report.contacted === 0) {
    return (
      <p className="max-w-3xl text-base leading-relaxed text-gray-700">
        Nothing logged yet. Calls, emails, and stage changes show up here as soon as you save them.
      </p>
    );
  }

  return (
    <p className="max-w-3xl text-base leading-relaxed text-gray-700">
      You&apos;ve contacted <Strong>{report.contacted}</Strong>{" "}
      {report.contacted === 1 ? "person" : "people"}
      {report.calls > 0 && (
        <>
          {" "}
          and logged <Strong>{report.calls}</Strong> {report.calls === 1 ? "call" : "calls"}
        </>
      )}
      . <Strong>{report.conversations}</Strong> answered ({formatRate(answerRate)}) and{" "}
      <Strong>{report.noAnswer}</Strong> {report.noAnswer === 1 ? "hasn't" : "haven't"} (
      {formatRate(noAnswerRate)}).
      {report.conversations > 0 && (
        <>
          {" "}
          <Strong>{report.interested}</Strong>{" "}
          {report.interested === 1 ? "has" : "have"} shown interest ({formatRate(interestRate)})
          {report.claimed > 0 && (
            <>
              , <Strong>{report.claimed}</Strong> claimed
            </>
          )}
          {report.interestedLost > 0 && (
            <>
              , <Strong>{report.interestedLost}</Strong> interested - lost (
              {formatRate(interestedLostRate)})
            </>
          )}
          , and <Strong>{report.notInterested}</Strong>{" "}
          {report.notInterested === 1 ? "is" : "are"} not interested ({formatRate(notInterestRate)}).
        </>
      )}
      {report.inConversation > 0 && (
        <>
          {" "}
          <Strong>{report.inConversation}</Strong>{" "}
          {report.inConversation === 1 ? "is" : "are"} still open.
        </>
      )}
      {report.silentDoNotContact > 0 && (
        <>
          {" "}
          The no-answer count includes <Strong>{report.silentDoNotContact}</Strong> marked do not
          contact.
        </>
      )}
    </p>
  );
}

function Strong({ children }: { children: ReactNode }) {
  return <strong className="font-semibold text-gray-900">{children}</strong>;
}

function classPriceTitle(instructor: {
  priceInitial: number | null;
  priceRenewal: number | null;
  avgClassPrice: number;
}): string {
  const initial = instructor.priceInitial;
  const renewal = instructor.priceRenewal;
  if (initial == null && renewal == null) {
    return `No listed pricing — using ${formatUsd(AVG_CLASS_PRICE_USD)} default`;
  }
  const parts: string[] = [];
  if (initial != null) parts.push(`initial ${formatUsd(initial)}`);
  if (renewal != null) parts.push(`renewal ${formatUsd(renewal)}`);
  return `${parts.join(" · ")} → avg ${formatUsd(instructor.avgClassPrice)}`;
}

function ReportAvgStudentsField({
  value,
  onSave,
}: {
  value: number | null;
  onSave: (value: number | null) => void;
}) {
  const [draft, setDraft] = useState(value == null ? "" : String(value));

  useEffect(() => {
    setDraft(value == null ? "" : String(value));
  }, [value]);

  function commit() {
    const trimmed = draft.trim();
    if (!trimmed) {
      setDraft("");
      if (value !== null) onSave(null);
      return;
    }
    const next = Number(trimmed);
    if (!Number.isFinite(next) || !Number.isInteger(next) || next < 0) {
      setDraft(value == null ? "" : String(value));
      return;
    }
    setDraft(String(next));
    if (next === value) return;
    onSave(next);
  }

  return (
    <label className="flex items-center gap-2 text-sm text-gray-600">
      <span className="sr-only">Average monthly students</span>
      <input
        type="number"
        min={0}
        step={1}
        inputMode="numeric"
        placeholder="10/mo"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
        }}
        className={`${selectClass} w-[6.5rem]`}
      />
      <span className="text-xs text-gray-400">students/mo</span>
    </label>
  );
}

function Kpi({
  label,
  hero,
  detail,
  accent,
}: {
  label: string;
  hero: string;
  detail: string;
  accent: string;
}) {
  return (
    <article
      className="rounded-lg border border-gray-200 bg-gray-50 px-4 py-4"
      style={{ borderTopWidth: 3, borderTopColor: accent }}
    >
      <p className="text-xs font-medium uppercase tracking-wide text-gray-400">{label}</p>
      <p className="mt-1 text-3xl font-bold tabular-nums text-gray-900">{hero}</p>
      <p className="mt-1 text-sm text-gray-600">{detail}</p>
    </article>
  );
}

function share(count: number, whole: number, wholeLabel: string): string {
  if (whole <= 0) return "No one yet";
  const noun = count === 1 ? "person" : "people";
  return `${count} ${noun} of ${whole} ${wholeLabel}`;
}

function SplitBar({ segments }: { segments: Segment[] }) {
  const total = segments.reduce((sum, segment) => sum + segment.count, 0);
  if (total <= 0) return null;
  const filled = segments.filter((segment) => segment.count > 0);
  const stackColumns = filled.map((segment) => `${segment.count}fr`).join(" ");

  return (
    <div className="space-y-5">
      <div
        className="h-10 overflow-hidden rounded-xl bg-gray-100"
        style={{ display: "grid", gridTemplateColumns: stackColumns }}
        role="img"
        aria-label={segments.map((s) => `${s.label} ${s.count}`).join(", ")}
      >
        {filled.map((segment) => {
          const pct = (segment.count / total) * 100;
          return (
            <div
              key={segment.key}
              className="relative overflow-hidden"
              style={{
                backgroundColor: segment.color,
                minWidth: 3,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
              title={`${segment.label}: ${segment.count} (${formatRate(rate(segment.count, total))})`}
            >
              {pct >= 14 && (
                <span
                  className="tabular-nums text-white"
                  style={{
                    fontSize: 12,
                    fontWeight: 700,
                    lineHeight: 1,
                    textAlign: "center",
                  }}
                >
                  {formatRate(rate(segment.count, total))}
                </span>
              )}
            </div>
          );
        })}
      </div>

      <ul className="space-y-3">
        {segments.map((segment) => {
          const pct = rate(segment.count, total) ?? 0;
          const fillPct = Math.max(pct * 100, segment.count > 0 ? 1.5 : 0);
          return (
            <li key={segment.key}>
              <div className="mb-1.5 flex items-baseline justify-between gap-3">
                <span className="flex min-w-0 items-center gap-2 text-sm font-medium text-gray-800">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-sm"
                    style={{ backgroundColor: segment.color }}
                    aria-hidden
                  />
                  {segment.label}
                </span>
                <span className="shrink-0 text-sm tabular-nums text-gray-600">
                  <span className="font-semibold text-gray-900">{segment.count}</span>
                  <span className="text-gray-400"> · </span>
                  {formatRate(pct)}
                </span>
              </div>
              <div className="h-3 overflow-hidden rounded-full bg-gray-100">
                <div
                  className="h-full rounded-full"
                  style={{
                    width: `${fillPct}%`,
                    maxWidth: "100%",
                    backgroundColor: segment.color,
                  }}
                />
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function MonthButton({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="flex h-8 w-8 items-center justify-center rounded-lg border border-gray-200 bg-white text-lg leading-none text-gray-700 hover:bg-gray-50"
    >
      {children}
    </button>
  );
}

function MonthLine({ summary }: { summary: CallWindowSummary }) {
  if (summary.calls === 0) {
    return (
      <p className="mt-4 text-sm text-gray-600">
        No calls this month. Emails and stage changes still count in the totals above.
      </p>
    );
  }
  return (
    <p className="mt-4 text-sm text-gray-600">
      <span className="font-medium text-gray-900">{summary.calls}</span>{" "}
      {summary.calls === 1 ? "call" : "calls"} to{" "}
      <span className="font-medium text-gray-900">{summary.people}</span>{" "}
      {summary.people === 1 ? "person" : "people"}
      {" · "}
      {formatRate(rate(summary.connected, summary.people))} connected
      {" · "}
      {formatRate(rate(summary.interested, summary.people))} interested now
      {" · "}
      {formatRate(rate(summary.notInterested, summary.people))} not interested now
      {summary.interestedLost > 0 && (
        <>
          {" · "}
          {formatRate(rate(summary.interestedLost, summary.people))} interested - lost
        </>
      )}
    </p>
  );
}

function LegendDot({ color, label }: { color: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="h-2 w-2 rounded-sm" style={{ backgroundColor: color }} aria-hidden />
      {label}
    </span>
  );
}

function DayCell({
  dayKey,
  stats,
  maxCalls,
  isToday,
  selected,
  onSelect,
}: {
  dayKey: string;
  stats: DailyCallStats | null;
  maxCalls: number;
  isToday: boolean;
  selected: boolean;
  onSelect: () => void;
}) {
  const calls = stats?.calls ?? 0;
  const people = stats?.people.length ?? 0;
  const interested = stats?.outcomes.interested ?? 0;
  const notInterested = stats?.outcomes.not_interested ?? 0;
  const wash =
    calls > 0 && maxCalls > 0 ? `rgba(193, 68, 14, ${0.08 + (calls / maxCalls) * 0.2})` : undefined;
  const label = [
    formatLongDay(dayKey),
    calls > 0 ? `${calls} ${calls === 1 ? "call" : "calls"}` : "no calls",
    people > 0 ? `${formatRate(rate(interested, people))} interested` : null,
    people > 0 ? `${formatRate(rate(notInterested, people))} not interested` : null,
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      aria-label={label}
      className={`flex min-h-[7.5rem] flex-col rounded-lg border p-2.5 text-left sm:min-h-[8.5rem] sm:p-3 ${
        selected ? "border-[#C1440E] ring-1 ring-[#C1440E]" : "border-gray-200"
      } ${calls === 0 ? "bg-white" : ""}`}
      style={wash ? { backgroundColor: wash } : undefined}
    >
      <span className={`text-xs sm:text-sm ${isToday ? "font-semibold text-[#C1440E]" : "text-gray-400"}`}>
        {Number(dayKey.slice(8, 10))}
        {isToday ? " · today" : ""}
      </span>
      {calls > 0 && stats && (
        <>
          <span className="mt-1.5 text-xl font-bold leading-none tabular-nums text-[#C1440E] sm:text-2xl">
            {calls}
          </span>
          <span className="mt-0.5 text-[11px] leading-tight text-gray-500 sm:text-xs">
            {calls === 1 ? "call" : "calls"}
            {" · "}
            {people} {people === 1 ? "person" : "people"}
          </span>
          <OutcomeBar outcomes={stats.outcomes} total={people} />
          <span className="mt-1.5 text-[11px] font-medium leading-tight text-emerald-700 sm:text-xs">
            {formatRate(rate(interested, people))} interested
          </span>
          <span className="text-[11px] leading-tight text-gray-500 sm:text-xs">
            {formatRate(rate(notInterested, people))} not interested
          </span>
        </>
      )}
    </button>
  );
}

function OutcomeBar({ outcomes, total }: { outcomes: Record<OutreachOutcome, number>; total: number }) {
  if (total <= 0) return null;
  const order: OutreachOutcome[] = [
    "interested",
    "claimed",
    "in_conversation",
    "interested_lost",
    "not_interested",
    "no_answer",
    "do_not_contact",
  ];
  return (
    <span className="mt-1.5 flex h-1.5 overflow-hidden rounded-full bg-white/80" aria-hidden>
      {order.map((outcome) =>
        outcomes[outcome] > 0 ? (
          <span
            key={outcome}
            style={{
              width: `${(outcomes[outcome] / total) * 100}%`,
              backgroundColor: OUTCOME_COLOR[outcome],
            }}
          />
        ) : null
      )}
    </span>
  );
}

function DayDetail({
  dayKey,
  stats,
  selectedId,
  onOpenContact,
}: {
  dayKey: string | null;
  stats: DailyCallStats | null;
  selectedId: string | null;
  onOpenContact: (id: string) => void;
}) {
  if (!dayKey) {
    return <p className="mt-5 text-sm text-gray-600">Select a day to see who you called.</p>;
  }

  const people = stats?.people.length ?? 0;
  const connected = stats?.people.filter((person) => person.connected).length ?? 0;

  return (
    <div className="mt-5 rounded-lg border border-gray-200 bg-white p-4 sm:p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-sm font-semibold text-gray-900">{formatLongDay(dayKey)}</h3>
        {stats && stats.calls > 0 && (
          <p className="text-sm text-gray-500">
            {stats.calls} {stats.calls === 1 ? "call" : "calls"} · {people}{" "}
            {people === 1 ? "person" : "people"}
          </p>
        )}
      </div>

      {!stats || stats.calls === 0 ? (
        <p className="mt-2 text-sm text-gray-600">No calls logged this day.</p>
      ) : (
        <>
          <p className="mt-2 text-sm text-gray-600">
            {formatRate(rate(connected, people))} connected that day
            {" · "}
            {formatRate(rate(stats.outcomes.interested, people))} interested now
            {" · "}
            {formatRate(rate(stats.outcomes.not_interested, people))} not interested now
            {stats.outcomes.interested_lost > 0 && (
              <>
                {" · "}
                {formatRate(rate(stats.outcomes.interested_lost, people))} interested - lost
              </>
            )}
            {stats.outcomes.claimed > 0 && (
              <>
                {" · "}
                {formatRate(rate(stats.outcomes.claimed, people))} claimed
              </>
            )}
            {stats.outcomes.in_conversation > 0 && (
              <>
                {" · "}
                {formatRate(rate(stats.outcomes.in_conversation, people))} still open
              </>
            )}
          </p>
          <p className="mt-1 text-sm text-gray-500">{dispositionLine(stats.dispositions)}</p>
          <ul className="mt-3 grid gap-1 sm:grid-cols-2 xl:grid-cols-3">
            {stats.people.map((person) => (
              <li key={person.id}>
                <button
                  type="button"
                  onClick={() => onOpenContact(person.id)}
                  className={`flex w-full items-center justify-between gap-3 rounded-md border border-transparent px-2 py-2.5 text-left hover:border-gray-200 hover:bg-gray-50 ${
                    selectedId === person.id ? "border-gray-200 bg-gray-50" : ""
                  }`}
                >
                  <span className="min-w-0">
                    <span className="block font-medium leading-snug text-gray-900 line-clamp-2">{person.name}</span>
                    <span className="mt-0.5 block text-xs text-gray-500">
                      {dispositionPhrase(person.dispositions)}
                    </span>
                  </span>
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${stagePill(person.stage)}`}
                  >
                    {STAGE_LABELS[person.stage]}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

function dispositionPhrase(dispositions: CallDisposition[]): string {
  if (dispositions.length === 0) return "Call logged";
  return dispositions.map((disposition) => DISPOSITION_LABELS[disposition]).join(" → ");
}

function dispositionLine(dispositions: Record<CallDisposition, number>): string {
  const parts: string[] = [];
  const order: CallDisposition[] = ["connected", "no_answer", "voicemail", "bad_number"];
  for (const key of order) {
    const count = dispositions[key];
    if (count > 0) parts.push(`${count} ${DISPOSITION_LABELS[key].toLowerCase()}`);
  }
  return parts.join(" · ");
}

function formatLongDay(dayKey: string): string {
  return new Date(`${dayKey}T12:00:00Z`).toLocaleDateString("en-US", {
    timeZone: "UTC",
    weekday: "long",
    month: "long",
    day: "numeric",
  });
}

function formatMonthLong(monthKey: string): string {
  return new Date(`${monthKey}-15T12:00:00Z`).toLocaleDateString("en-US", {
    timeZone: "UTC",
    month: "long",
    year: "numeric",
  });
}
