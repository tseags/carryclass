import { describe, expect, it } from "vitest";
import {
  buildOutreachReport,
  formatRate,
  monthGrid,
  pacificWeekdayIndex,
  rate,
  shiftMonth,
  summarizeCallDays,
  type OutreachReportEvent,
  type ReportContact,
} from "./report";

function contact(partial: Partial<ReportContact> & Pick<ReportContact, "id" | "stage">): ReportContact {
  return {
    displayName: partial.displayName ?? partial.id,
    lastContactedAt: null,
    doNotContact: false,
    ...partial,
  };
}

function call(
  partial: Partial<OutreachReportEvent> & Pick<OutreachReportEvent, "contactId" | "occurredAt">
): OutreachReportEvent {
  return {
    id: partial.id ?? `${partial.contactId}-${partial.occurredAt}`,
    contactId: partial.contactId,
    type: partial.type ?? "call",
    occurredAt: partial.occurredAt,
    disposition: partial.disposition === undefined ? "no_answer" : partial.disposition,
    toStage: partial.toStage ?? null,
  };
}

describe("outreach report", () => {
  it("ignores people who were never contacted, including do-not-contact with no outreach", () => {
    const report = buildOutreachReport(
      [
        contact({ id: "a", stage: "not_contacted" }),
        contact({ id: "b", stage: "do_not_contact", doNotContact: true }),
      ],
      []
    );
    expect(report.instructors).toBe(2);
    expect(report.contacted).toBe(0);
    expect(report.conversations).toBe(0);
    expect(report.days).toEqual([]);
  });

  it("counts a no-answer or voicemail as contacted and not answered", () => {
    const report = buildOutreachReport(
      [
        contact({ id: "a", stage: "called_no_answer", displayName: "Ada" }),
        contact({ id: "b", stage: "called", displayName: "Bea" }),
      ],
      [
        call({ contactId: "a", occurredAt: "2026-12-07T20:00:00.000Z", disposition: "no_answer" }),
        call({ contactId: "b", occurredAt: "2026-12-07T21:00:00.000Z", disposition: "voicemail" }),
      ]
    );
    expect(report.contacted).toBe(2);
    expect(report.noAnswer).toBe(2);
    expect(report.conversations).toBe(0);
    expect(report.calls).toBe(2);
    expect(report.callDispositions).toMatchObject({ no_answer: 1, voicemail: 1 });
    expect(report.days).toHaveLength(1);
    expect(report.days[0].people).toHaveLength(2);
    expect(report.days[0].outcomes.no_answer).toBe(2);
  });

  it("treats a connected call as a conversation that is still open until a decision is set", () => {
    const report = buildOutreachReport(
      [contact({ id: "a", stage: "called", displayName: "Ada" })],
      [call({ contactId: "a", occurredAt: "2026-12-07T20:00:00.000Z", disposition: "connected" })]
    );
    expect(report.conversations).toBe(1);
    expect(report.inConversation).toBe(1);
    expect(report.interested).toBe(0);
    expect(report.days[0].people[0].connected).toBe(true);
  });

  it("treats a manual stage change to called / called_no_answer as a call when none was logged", () => {
    const report = buildOutreachReport(
      [
        contact({ id: "talked", stage: "called", displayName: "Talked" }),
        contact({ id: "missed", stage: "called_no_answer", displayName: "Missed" }),
      ],
      [
        {
          id: "s1",
          contactId: "talked",
          type: "stage_change",
          occurredAt: "2026-12-04T23:00:00.000Z",
          disposition: null,
          toStage: "called",
        },
        {
          id: "s2",
          contactId: "missed",
          type: "stage_change",
          occurredAt: "2026-12-05T23:00:00.000Z",
          disposition: null,
          toStage: "called_no_answer",
        },
      ]
    );
    expect(report.contacted).toBe(2);
    expect(report.conversations).toBe(1);
    expect(report.noAnswer).toBe(1);
    expect(report.calls).toBe(2);
    expect(report.callDispositions).toMatchObject({ connected: 1, no_answer: 1 });
    expect(report.days.map((day) => [day.dayKey, day.calls])).toEqual([
      ["2026-12-04", 1],
      ["2026-12-05", 1],
    ]);
    expect(report.inConversation).toBe(1);
  });

  it("keeps a logged voicemail on stage called as no answer, not a conversation", () => {
    const report = buildOutreachReport(
      [contact({ id: "a", stage: "called", displayName: "Ada" })],
      [call({ contactId: "a", occurredAt: "2026-12-07T20:00:00.000Z", disposition: "voicemail" })]
    );
    expect(report.contacted).toBe(1);
    expect(report.conversations).toBe(0);
    expect(report.noAnswer).toBe(1);
  });

  it("does not invent a second call when a real call was already logged", () => {
    const report = buildOutreachReport(
      [contact({ id: "a", stage: "called_no_answer", displayName: "Ada" })],
      [
        call({ contactId: "a", occurredAt: "2026-12-07T20:00:00.000Z", disposition: "no_answer" }),
        {
          id: "s1",
          contactId: "a",
          type: "stage_change",
          occurredAt: "2026-12-07T20:00:01.000Z",
          disposition: null,
          toStage: "called_no_answer",
        },
      ]
    );
    expect(report.calls).toBe(1);
    expect(report.callDispositions.no_answer).toBe(1);
  });

  it("keeps the call on the day it happened and uses the person's current stage", () => {
    const report = buildOutreachReport(
      [contact({ id: "a", stage: "interested", displayName: "Ada" })],
      [
        call({ contactId: "a", occurredAt: "2026-12-07T20:00:00.000Z", disposition: "connected" }),
        {
          id: "stage",
          contactId: "a",
          type: "stage_change",
          occurredAt: "2026-12-08T18:00:00.000Z",
          disposition: null,
          toStage: "interested",
        },
      ]
    );
    expect(report.interested).toBe(1);
    expect(report.conversations).toBe(1);
    expect(report.days.map((day) => day.dayKey)).toEqual(["2026-12-07"]);
    expect(report.days[0].outcomes.interested).toBe(1);
    expect(formatRate(rate(report.interested, report.conversations))).toBe("100%");
  });

  it("splits answered people into interested, interested lost, not interested, claimed, and still open", () => {
    const report = buildOutreachReport(
      [
        contact({ id: "yes", stage: "interested" }),
        contact({ id: "lost", stage: "interested_lost" }),
        contact({ id: "no", stage: "not_interested" }),
        contact({ id: "won", stage: "claimed" }),
        contact({ id: "open", stage: "replied" }),
        contact({ id: "miss", stage: "called_no_answer" }),
      ],
      [
        call({ contactId: "yes", occurredAt: "2026-12-07T18:00:00.000Z", disposition: "connected" }),
        call({ contactId: "lost", occurredAt: "2026-12-07T18:30:00.000Z", disposition: "connected" }),
        call({ contactId: "no", occurredAt: "2026-12-07T19:00:00.000Z", disposition: "connected" }),
        call({ contactId: "miss", occurredAt: "2026-12-07T22:00:00.000Z", disposition: "no_answer" }),
      ]
    );
    expect(report.contacted).toBe(6);
    expect(report.conversations).toBe(5);
    expect(report.noAnswer).toBe(1);
    expect(report.interested).toBe(1);
    expect(report.interestedLost).toBe(1);
    expect(report.notInterested).toBe(1);
    expect(report.claimed).toBe(1);
    expect(report.inConversation).toBe(1);
    expect(report.conversations).toBe(
      report.interested +
        report.interestedLost +
        report.notInterested +
        report.claimed +
        report.inConversation +
        report.doNotContactTalked
    );
    expect(report.noAnswer + report.conversations).toBe(report.contacted);
  });

  it("counts an email with no reply as contacted and no answer, and leaves the calendar empty", () => {
    const report = buildOutreachReport(
      [contact({ id: "a", stage: "emailed" })],
      [
        {
          id: "email",
          contactId: "a",
          type: "email",
          occurredAt: "2026-12-07T20:00:00.000Z",
          disposition: null,
          toStage: null,
        },
      ]
    );
    expect(report.contacted).toBe(1);
    expect(report.noAnswer).toBe(1);
    expect(report.emails).toBe(1);
    expect(report.calls).toBe(0);
    expect(report.days).toEqual([]);
  });

  it("collapses repeat calls on the same day to one person and buckets by Pacific day", () => {
    const report = buildOutreachReport(
      [contact({ id: "a", stage: "called", displayName: "Ada" })],
      [
        // Dec 7, 11:30pm Pacific (PST, UTC-8).
        call({ id: "1", contactId: "a", occurredAt: "2026-12-08T07:30:00.000Z", disposition: "no_answer" }),
        // Dec 8, 12:30am Pacific.
        call({ id: "2", contactId: "a", occurredAt: "2026-12-08T08:30:00.000Z", disposition: "connected" }),
        call({ id: "3", contactId: "a", occurredAt: "2026-12-08T09:00:00.000Z", disposition: "connected" }),
      ]
    );
    expect(report.calls).toBe(3);
    expect(report.days.map((day) => [day.dayKey, day.calls, day.people.length])).toEqual([
      ["2026-12-07", 1, 1],
      ["2026-12-08", 2, 1],
    ]);
    expect(report.days[1].people[0].dispositions).toEqual(["connected", "connected"]);
    expect(report.days[1].people[0].connected).toBe(true);
    expect(report.conversations).toBe(1);
  });

  it("keeps a do-not-contact who never answered inside no answer, and one who talked on their own", () => {
    const report = buildOutreachReport(
      [
        contact({ id: "quiet", stage: "do_not_contact", doNotContact: true, displayName: "Quiet" }),
        contact({ id: "talked", stage: "do_not_contact", doNotContact: true, displayName: "Talked" }),
      ],
      [
        call({ contactId: "quiet", occurredAt: "2026-12-07T18:00:00.000Z", disposition: "no_answer" }),
        call({ contactId: "talked", occurredAt: "2026-12-07T19:00:00.000Z", disposition: "connected" }),
        {
          id: "was-interested",
          contactId: "talked",
          type: "stage_change",
          occurredAt: "2026-12-07T19:05:00.000Z",
          disposition: null,
          toStage: "interested",
        },
      ]
    );
    expect(report.contacted).toBe(2);
    expect(report.silentDoNotContact).toBe(1);
    expect(report.doNotContactTalked).toBe(1);
    expect(report.noAnswer).toBe(1);
    expect(report.conversations).toBe(1);
    expect(report.interested).toBe(0);
    expect(report.noAnswer + report.conversations).toBe(report.contacted);
  });

  it("summarizes a month without double-counting someone called on two days", () => {
    const report = buildOutreachReport(
      [
        contact({ id: "a", stage: "interested", displayName: "Ada" }),
        contact({ id: "b", stage: "not_interested", displayName: "Bea" }),
      ],
      [
        call({ contactId: "a", occurredAt: "2026-12-01T18:00:00.000Z", disposition: "no_answer" }),
        call({ contactId: "a", occurredAt: "2026-12-03T18:00:00.000Z", disposition: "connected" }),
        call({ contactId: "b", occurredAt: "2026-12-03T19:00:00.000Z", disposition: "connected" }),
      ]
    );
    const summary = summarizeCallDays(report.days);
    expect(summary).toEqual({
      calls: 3,
      people: 2,
      interestedLost: 0,
      connected: 2,
      interested: 1,
      notInterested: 1,
    });
  });

  it("formats rates and lays out a Sunday-first month", () => {
    expect(formatRate(rate(1, 3))).toBe("33%");
    expect(formatRate(rate(0, 4))).toBe("0%");
    expect(formatRate(rate(1, 0))).toBe("—");
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
    expect(shiftMonth("2026-01", -1)).toBe("2025-12");
    expect(pacificWeekdayIndex("2026-12-01")).toBe(2);
    const grid = monthGrid("2026-12");
    expect(grid[2]).toBe("2026-12-01");
    expect(grid.filter(Boolean)).toHaveLength(31);
    expect(grid.length % 7).toBe(0);
  });
});
