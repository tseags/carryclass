import { PAYMENTS_TIME_ZONE, addDays, pacificDayKey } from "@/lib/payments-time";
import { dayKeyToInstant, type CallDisposition, type OutreachStageId } from "./sequence";

/**
 * Live outreach totals, derived from the contact's current stage plus the
 * calls, emails, and stage changes already logged.
 *
 * Contacted: a call, an email, or a stage past "not contacted".
 *   Do-not-contact with no outreach does not count.
 * Answered: a connected call, a manual stage change to "called" /
 *   follow_up (dropdown used instead of logging a call), or replied /
 *   interested / interested lost / not interested / claimed — including
 *   ones they later moved off of. Stage "called" after only a voicemail
 *   still counts as no answer.
 * No answer: contacted and never answered. Voicemail counts as no answer.
 * Interested (KPI): currently interested, or a confirmed move from
 *   interested → claimed / interested - lost. Moves from interested to
 *   anything else are treated as a mistaken stage pick and do not count.
 * Interested lost, not interested, claimed, and still open are where an
 *   answered person stands right now.
 *
 * Manual stage changes to called / called_no_answer / follow_up count as
 * calls when that contact has no call activity yet (dropdown used instead
 * of "log a call").
 */

export interface OutreachReportEvent {
  id: string;
  contactId: string;
  type: "call" | "email" | "stage_change";
  occurredAt: string;
  disposition: CallDisposition | null;
  fromStage: OutreachStageId | null;
  toStage: OutreachStageId | null;
}

export interface ReportContact {
  id: string;
  displayName: string;
  stage: OutreachStageId;
  lastContactedAt: string | null;
  doNotContact: boolean;
}

export type OutreachOutcome =
  | "no_answer"
  | "in_conversation"
  | "interested"
  | "interested_lost"
  | "not_interested"
  | "claimed"
  | "do_not_contact";

export interface DailyPerson {
  id: string;
  name: string;
  stage: OutreachStageId;
  outcome: OutreachOutcome;
  /** Connected at least once on this day. */
  connected: boolean;
  /** Call dispositions that day, oldest first. */
  dispositions: CallDisposition[];
}

export interface DailyCallStats {
  dayKey: string;
  calls: number;
  dispositions: Record<CallDisposition, number>;
  outcomes: Record<OutreachOutcome, number>;
  people: DailyPerson[];
}

export interface OutreachReport {
  instructors: number;
  contacted: number;
  /** Contacted, and never answered. Includes do-not-contact who never answered. */
  noAnswer: number;
  /** Ever answered, including people later marked do not contact. */
  conversations: number;
  /**
   * Funnel: currently interested, or a logged move interested → claimed /
   * interested - lost. Other exits from interested do not count.
   */
  interested: number;
  /** Showed interest, then decided not to move forward. */
  interestedLost: number;
  notInterested: number;
  claimed: number;
  /** Answered, and not yet interested, not interested, claimed, or do not contact. */
  inConversation: number;
  /** Answered, and now marked do not contact. */
  doNotContactTalked: number;
  /** Never answered, and marked do not contact. Already included in `noAnswer`. */
  silentDoNotContact: number;
  calls: number;
  emails: number;
  callDispositions: Record<CallDisposition, number>;
  outcomes: Record<OutreachOutcome, number>;
  days: DailyCallStats[];
}

export interface CallWindowSummary {
  calls: number;
  people: number;
  /** Unique people who connected on at least one call in the window. */
  connected: number;
  interested: number;
  interestedLost: number;
  notInterested: number;
}

const CONTACTED_STAGES = new Set<OutreachStageId>([
  "called",
  "called_no_answer",
  "emailed",
  "follow_up",
  "replied",
  "interested",
  "interested_lost",
  "not_interested",
  "claimed",
]);

/** Stages that mean a real conversation happened (answered the phone or replied). */
const CONVERSATION_STAGES = new Set<OutreachStageId>([
  "replied",
  "interested",
  "interested_lost",
  "not_interested",
  "claimed",
]);

/** Manual stage picks that stand in for logging a call. */
export const MANUAL_CALL_STAGES = ["called", "called_no_answer", "follow_up"] as const;
export type ManualCallStage = (typeof MANUAL_CALL_STAGES)[number];

export function isManualCallStage(stage: OutreachStageId | null | undefined): stage is ManualCallStage {
  return Boolean(stage && (MANUAL_CALL_STAGES as readonly string[]).includes(stage));
}

/** Disposition implied when the stage dropdown was used instead of logging a call. */
export function dispositionForManualCallStage(stage: ManualCallStage): CallDisposition {
  return stage === "called_no_answer" ? "no_answer" : "connected";
}

const OUTCOME_SORT: Record<OutreachOutcome, number> = {
  interested: 0,
  claimed: 1,
  in_conversation: 2,
  interested_lost: 3,
  not_interested: 4,
  no_answer: 5,
  do_not_contact: 6,
};

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function rate(part: number, whole: number): number | null {
  if (whole <= 0) return null;
  return part / whole;
}

export function formatRate(value: number | null): string {
  if (value == null || Number.isNaN(value)) return "—";
  return `${Math.round(value * 100)}%`;
}

/** Default when avgMonthlyStudents is unset — matches the drawer/report placeholder. */
export const DEFAULT_AVG_MONTHLY_STUDENTS = 10;
/**
 * Fallback class price when an instructor has no initial/renewal pricing listed.
 * Also used in copy when describing the default.
 */
export const AVG_CLASS_PRICE_USD = 250;
/** CarryClass take rate on GMV for revenue pipeline. */
export const GMV_REVENUE_RATE = 0.06;
/** CarryClass profit rate on GMV for profit pipeline. */
export const GMV_PROFIT_RATE = 0.03;

/**
 * Average of listed initial + renewal. If only one is listed, use that.
 * If neither is listed, fall back to {@link AVG_CLASS_PRICE_USD}.
 */
export function averageClassPriceUsd(
  priceInitial: number | null | undefined,
  priceRenewal: number | null | undefined
): number {
  const parts: number[] = [];
  if (priceInitial != null && Number.isFinite(priceInitial) && priceInitial > 0) {
    parts.push(priceInitial);
  }
  if (priceRenewal != null && Number.isFinite(priceRenewal) && priceRenewal > 0) {
    parts.push(priceRenewal);
  }
  if (parts.length === 0) return AVG_CLASS_PRICE_USD;
  return parts.reduce((sum, n) => sum + n, 0) / parts.length;
}

export interface GmvPipelineContact {
  id: string;
  displayName: string;
  stage: OutreachStageId;
  avgMonthlyStudents: number | null;
  /** Listed 16hr initial price in USD, when known. */
  priceInitial: number | null;
  /** Listed 8hr renewal price in USD, when known. */
  priceRenewal: number | null;
}

export interface GmvPipelineProjection {
  /** Instructors currently in interested or claimed. */
  interestedCount: number;
  monthlyStudents: number;
  monthlyGmv: number;
  annualizedGmv: number;
  /** 6% of GMV. */
  monthlyRevenue: number;
  annualizedRevenue: number;
  /** 3% of GMV. */
  monthlyProfit: number;
  annualizedProfit: number;
  instructors: Array<{
    id: string;
    displayName: string;
    stage: OutreachStageId;
    avgMonthlyStudents: number | null;
    effectiveMonthlyStudents: number;
    priceInitial: number | null;
    priceRenewal: number | null;
    /** Average of listed initial/renewal, or $250 fallback. */
    avgClassPrice: number;
    monthlyGmv: number;
  }>;
}

export function resolveAvgMonthlyStudents(value: number | null | undefined): number {
  if (value == null || !Number.isFinite(value) || value < 0) return DEFAULT_AVG_MONTHLY_STUDENTS;
  return value;
}

export function formatUsd(amount: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(amount);
}

/** Stages that count toward live GMV pipeline (still converting / live). */
export const GMV_PIPELINE_STAGES = new Set<OutreachStageId>(["interested", "claimed"]);

/** GMV from instructors currently interested or claimed. */
export function projectGmvPipeline(contacts: GmvPipelineContact[]): GmvPipelineProjection {
  const instructors = contacts
    .filter((contact) => GMV_PIPELINE_STAGES.has(contact.stage))
    .map((contact) => {
      const effectiveMonthlyStudents = resolveAvgMonthlyStudents(contact.avgMonthlyStudents);
      const avgClassPrice = averageClassPriceUsd(contact.priceInitial, contact.priceRenewal);
      return {
        id: contact.id,
        displayName: contact.displayName,
        stage: contact.stage,
        avgMonthlyStudents: contact.avgMonthlyStudents,
        effectiveMonthlyStudents,
        priceInitial: contact.priceInitial,
        priceRenewal: contact.priceRenewal,
        avgClassPrice,
        monthlyGmv: effectiveMonthlyStudents * avgClassPrice,
      };
    })
    .sort(
      (a, b) =>
        (a.stage === "claimed" ? 0 : 1) - (b.stage === "claimed" ? 0 : 1) ||
        a.displayName.localeCompare(b.displayName)
    );

  const monthlyStudents = instructors.reduce(
    (sum, instructor) => sum + instructor.effectiveMonthlyStudents,
    0
  );
  const monthlyGmv = instructors.reduce((sum, instructor) => sum + instructor.monthlyGmv, 0);
  const annualizedGmv = monthlyGmv * 12;
  const monthlyRevenue = monthlyGmv * GMV_REVENUE_RATE;
  const annualizedRevenue = annualizedGmv * GMV_REVENUE_RATE;
  const monthlyProfit = monthlyGmv * GMV_PROFIT_RATE;
  const annualizedProfit = annualizedGmv * GMV_PROFIT_RATE;
  return {
    interestedCount: instructors.length,
    monthlyStudents,
    monthlyGmv,
    annualizedGmv,
    monthlyRevenue,
    annualizedRevenue,
    monthlyProfit,
    annualizedProfit,
    instructors,
  };
}

export function toReportEvent(
  contactId: string,
  activity: {
    id: string;
    type: OutreachReportEvent["type"] | "note";
    occurredAt: string;
    disposition: CallDisposition | null;
    fromStage?: OutreachStageId | null;
    toStage: OutreachStageId | null;
  }
): OutreachReportEvent | null {
  if (activity.type === "note") return null;
  return {
    id: activity.id,
    contactId,
    type: activity.type,
    occurredAt: activity.occurredAt,
    disposition: activity.disposition,
    fromStage: activity.fromStage ?? null,
    toStage: activity.toStage,
  };
}

export function shiftMonth(monthKey: string, delta: number): string {
  const [y, m] = monthKey.split("-").map(Number);
  const shifted = new Date(Date.UTC(y, m - 1 + delta, 1));
  const month = String(shifted.getUTCMonth() + 1).padStart(2, "0");
  return `${shifted.getUTCFullYear()}-${month}`;
}

/** 0 = Sunday … 6 = Saturday, in Pacific time. */
export function pacificWeekdayIndex(dayKey: string): number {
  const name = new Intl.DateTimeFormat("en-US", {
    timeZone: PAYMENTS_TIME_ZONE,
    weekday: "short",
  }).format(dayKeyToInstant(dayKey));
  const idx = WEEKDAYS.indexOf(name);
  return idx < 0 ? 0 : idx;
}

/** Sunday-first cells for a "YYYY-MM" month. Nulls pad the leading and trailing days. */
export function monthGrid(monthKey: string): Array<string | null> {
  const start = `${monthKey}-01`;
  const cells: Array<string | null> = Array.from({ length: pacificWeekdayIndex(start) }, () => null);
  let cursor = start;
  while (cursor.slice(0, 7) === monthKey) {
    cells.push(cursor);
    cursor = addDays(cursor, 1);
  }
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

export function summarizeCallDays(days: DailyCallStats[]): CallWindowSummary {
  let calls = 0;
  const people = new Map<string, { connected: boolean; outcome: OutreachOutcome }>();
  for (const day of days) {
    calls += day.calls;
    for (const person of day.people) {
      const prev = people.get(person.id);
      if (prev) {
        prev.connected = prev.connected || person.connected;
        prev.outcome = person.outcome;
      } else {
        people.set(person.id, { connected: person.connected, outcome: person.outcome });
      }
    }
  }
  let connected = 0;
  let interested = 0;
  let interestedLost = 0;
  let notInterested = 0;
  for (const person of people.values()) {
    if (person.connected) connected += 1;
    if (person.outcome === "interested") interested += 1;
    if (person.outcome === "interested_lost") interestedLost += 1;
    if (person.outcome === "not_interested") notInterested += 1;
  }
  return { calls, people: people.size, connected, interested, interestedLost, notInterested };
}

function emptyDispositions(): Record<CallDisposition, number> {
  return { no_answer: 0, voicemail: 0, connected: 0, bad_number: 0 };
}

function emptyOutcomes(): Record<OutreachOutcome, number> {
  return {
    no_answer: 0,
    in_conversation: 0,
    interested: 0,
    interested_lost: 0,
    not_interested: 0,
    claimed: 0,
    do_not_contact: 0,
  };
}

function wasContacted(contact: ReportContact, events: OutreachReportEvent[]): boolean {
  if (contact.lastContactedAt) return true;
  if (CONTACTED_STAGES.has(contact.stage)) return true;
  for (const event of events) {
    if (event.type === "call" || event.type === "email") return true;
    if (
      event.type === "stage_change" &&
      event.toStage &&
      event.toStage !== "not_contacted" &&
      event.toStage !== "do_not_contact"
    ) {
      return true;
    }
  }
  return false;
}

function hadConversation(contact: ReportContact, events: OutreachReportEvent[]): boolean {
  if (CONVERSATION_STAGES.has(contact.stage)) return true;
  const calls = events.filter((event) => event.type === "call");
  if (calls.some((event) => event.disposition === "connected")) return true;
  for (const event of events) {
    if (event.toStage && CONVERSATION_STAGES.has(event.toStage)) return true;
    // Dropdown to "called" / follow_up means they talked; "called_no_answer" does not.
    if (event.type === "stage_change" && (event.toStage === "called" || event.toStage === "follow_up")) {
      return true;
    }
  }
  // Still on "called" with no call history = used the dropdown, not a voicemail log.
  if (contact.stage === "called" && calls.length === 0) return true;
  return false;
}

/**
 * When someone only flipped the stage dropdown, turn those call stages into
 * call events so the calendar and disposition totals match what they did.
 * Contacts that already have a real call keep their logged history as-is.
 */
export function expandStageChangesIntoCalls(events: OutreachReportEvent[]): OutreachReportEvent[] {
  const byContact = new Map<string, OutreachReportEvent[]>();
  for (const event of events) {
    const list = byContact.get(event.contactId);
    if (list) list.push(event);
    else byContact.set(event.contactId, [event]);
  }

  const expanded: OutreachReportEvent[] = [];
  for (const [contactId, list] of byContact) {
    const sorted = [...list].sort((a, b) => a.occurredAt.localeCompare(b.occurredAt));
    const hasCall = sorted.some((event) => event.type === "call");
    expanded.push(...sorted);
    if (hasCall) continue;
    for (const event of sorted) {
      if (event.type !== "stage_change" || !isManualCallStage(event.toStage)) continue;
      expanded.push({
        id: `implied-call:${event.id}`,
        contactId,
        type: "call",
        occurredAt: event.occurredAt,
        disposition: dispositionForManualCallStage(event.toStage),
        fromStage: null,
        toStage: null,
      });
    }
  }
  return expanded.sort((a, b) => a.occurredAt.localeCompare(b.occurredAt) || a.id.localeCompare(b.id));
}

function currentOutcome(contact: ReportContact, conversation: boolean): OutreachOutcome {
  const doNotContact = contact.stage === "do_not_contact" || contact.doNotContact;
  if (doNotContact && conversation) return "do_not_contact";
  if (doNotContact) return "no_answer";
  if (contact.stage === "claimed") return "claimed";
  if (contact.stage === "interested") return "interested";
  if (contact.stage === "interested_lost") return "interested_lost";
  if (contact.stage === "not_interested") return "not_interested";
  if (conversation) return "in_conversation";
  return "no_answer";
}

/** Confirmed next steps after interest — not mistaken moves off interested. */
const INTEREST_CONFIRMED_NEXT = new Set<OutreachStageId>(["claimed", "interested_lost"]);

/**
 * Interested now, or a real handoff: interested → claimed / interested - lost.
 * Interested → follow-up (etc.) does not count — usually a wrong stage pick.
 */
export function wasEverInterested(
  contact: ReportContact,
  events: OutreachReportEvent[]
): boolean {
  if (contact.stage === "interested") return true;
  for (const event of events) {
    if (
      event.type === "stage_change" &&
      event.fromStage === "interested" &&
      event.toStage &&
      INTEREST_CONFIRMED_NEXT.has(event.toStage)
    ) {
      return true;
    }
  }
  return false;
}

export function buildOutreachReport(
  contacts: ReportContact[],
  events: OutreachReportEvent[]
): OutreachReport {
  const normalized = expandStageChangesIntoCalls(events);
  const byContact = new Map<string, OutreachReportEvent[]>();
  for (const event of normalized) {
    const list = byContact.get(event.contactId);
    if (list) list.push(event);
    else byContact.set(event.contactId, [event]);
  }
  for (const list of byContact.values()) {
    list.sort((a, b) => a.occurredAt.localeCompare(b.occurredAt));
  }

  const contactById = new Map(contacts.map((contact) => [contact.id, contact]));
  const outcomes = emptyOutcomes();
  let everInterested = 0;
  let silentDoNotContact = 0;
  const snapshotById = new Map<
    string,
    { name: string; stage: OutreachStageId; outcome: OutreachOutcome }
  >();

  for (const contact of contacts) {
    const contactEvents = byContact.get(contact.id) ?? [];
    if (!wasContacted(contact, contactEvents)) continue;
    const conversation = hadConversation(contact, contactEvents);
    const outcome = currentOutcome(contact, conversation);
    outcomes[outcome] += 1;
    if (conversation && wasEverInterested(contact, contactEvents)) everInterested += 1;
    if (!conversation && (contact.doNotContact || contact.stage === "do_not_contact")) {
      silentDoNotContact += 1;
    }
    snapshotById.set(contact.id, {
      name: contact.displayName,
      stage: contact.stage,
      outcome,
    });
  }

  const contacted = snapshotById.size;
  const callDispositions = emptyDispositions();
  let calls = 0;
  let emails = 0;

  const dayMap = new Map<
    string,
    {
      calls: number;
      dispositions: Record<CallDisposition, number>;
      people: Map<string, { dispositions: CallDisposition[]; connected: boolean }>;
    }
  >();

  for (const event of normalized) {
    if (!contactById.has(event.contactId)) continue;
    if (event.type === "email") emails += 1;
    if (event.type !== "call") continue;
    calls += 1;
    const dayKey = pacificDayKey(event.occurredAt);
    let bucket = dayMap.get(dayKey);
    if (!bucket) {
      bucket = { calls: 0, dispositions: emptyDispositions(), people: new Map() };
      dayMap.set(dayKey, bucket);
    }
    bucket.calls += 1;
    if (event.disposition) {
      bucket.dispositions[event.disposition] += 1;
      callDispositions[event.disposition] += 1;
    }
    let person = bucket.people.get(event.contactId);
    if (!person) {
      person = { dispositions: [], connected: false };
      bucket.people.set(event.contactId, person);
    }
    if (event.disposition) {
      person.dispositions.push(event.disposition);
      if (event.disposition === "connected") person.connected = true;
    }
  }

  const days: DailyCallStats[] = [...dayMap.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([dayKey, bucket]) => {
      const dayOutcomes = emptyOutcomes();
      const people: DailyPerson[] = [];
      for (const [id, person] of bucket.people) {
        const snap = snapshotById.get(id);
        const contact = contactById.get(id);
        const outcome = snap?.outcome ?? "no_answer";
        dayOutcomes[outcome] += 1;
        people.push({
          id,
          name: snap?.name ?? contact?.displayName ?? "Instructor",
          stage: snap?.stage ?? contact?.stage ?? "called",
          outcome,
          connected: person.connected,
          dispositions: person.dispositions,
        });
      }
      people.sort(
        (a, b) => OUTCOME_SORT[a.outcome] - OUTCOME_SORT[b.outcome] || a.name.localeCompare(b.name)
      );
      return {
        dayKey,
        calls: bucket.calls,
        dispositions: bucket.dispositions,
        outcomes: dayOutcomes,
        people,
      };
    });

  return {
    instructors: contacts.length,
    contacted,
    noAnswer: outcomes.no_answer,
    conversations: contacted - outcomes.no_answer,
    interested: everInterested,
    interestedLost: outcomes.interested_lost,
    notInterested: outcomes.not_interested,
    claimed: outcomes.claimed,
    inConversation: outcomes.in_conversation,
    doNotContactTalked: outcomes.do_not_contact,
    silentDoNotContact,
    calls,
    emails,
    callDispositions,
    outcomes,
    days,
  };
}
