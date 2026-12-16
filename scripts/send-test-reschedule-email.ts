/**
 * One-off: send a reschedule invite to a test inbox using a real upcoming PAID booking.
 *
 *   npx tsx scripts/send-test-reschedule-email.ts matthiasseager@gmail.com
 */
import { config } from "dotenv";
import { resolve } from "node:path";

for (const file of [".env", ".env.local"]) {
  config({ path: resolve(process.cwd(), file), override: true, quiet: true });
}

async function main() {
  const recipient = (process.argv[2] || "").trim().toLowerCase();
  if (!recipient || !recipient.includes("@")) {
    console.error("Usage: npx tsx scripts/send-test-reschedule-email.ts email@example.com");
    process.exit(1);
  }

  const { prisma } = await import("../src/lib/db");
  const { ensureDemoBookingData, DEMO_BOOKING_VENDOR_SLUG } = await import(
    "../src/lib/demo-booking-seed-shared"
  );
  const { createRescheduleLink } = await import("../src/lib/reschedule-booking");
  const {
    sendRescheduleInviteEmail,
    rescheduleMagicLinkUrl,
  } = await import("../src/lib/reschedule-emails");
  const { generateConfirmationCode } = await import(
    "../src/lib/booking-confirmation-code"
  );

  await ensureDemoBookingData(prisma);

  const now = new Date();
  let booking = await prisma.booking.findFirst({
    where: {
      status: "PAID",
      customerEmail: { not: "" },
      classSession: { startsAt: { gt: now } },
    },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      customerName: true,
      customerEmail: true,
      confirmationCode: true,
      vendor: { select: { slug: true, name: true } },
      classSession: { select: { startsAt: true, classType: true, title: true } },
    },
  });

  if (!booking) {
    const vendor = await prisma.vendor.findUnique({
      where: { slug: DEMO_BOOKING_VENDOR_SLUG },
      select: { id: true, slug: true, name: true },
    });
    const session = await prisma.classSession.findFirst({
      where: {
        vendor: { slug: DEMO_BOOKING_VENDOR_SLUG },
        startsAt: { gt: now },
        classType: "initial",
      },
      orderBy: { startsAt: "asc" },
    });
    if (!vendor || !session) {
      console.error("Demo vendor/sessions missing after seed.");
      process.exit(1);
    }

    const createdBooking = await prisma.booking.create({
      data: {
        vendorId: vendor.id,
        classSessionId: session.id,
        confirmationCode: generateConfirmationCode(),
        customerEmail: recipient,
        customerName: "Matthias Seager",
        classAmountCents: session.priceCents,
        serviceFeeCents: 0,
        passThroughCents: 0,
        totalAmountCents: session.priceCents,
        status: "PAID",
        paidAt: now,
      },
      select: {
        id: true,
        customerName: true,
        customerEmail: true,
        confirmationCode: true,
        vendor: { select: { slug: true, name: true } },
        classSession: { select: { startsAt: true, classType: true, title: true } },
      },
    });
    await prisma.classSession.update({
      where: { id: session.id },
      data: { enrolled: { increment: 1 } },
    });
    booking = createdBooking;
    console.log("Created demo PAID booking for test send");
  }

  console.log("Using booking", {
    id: booking.id,
    vendor: booking.vendor.slug,
    originalEmail: booking.customerEmail,
    classStartsAt: booking.classSession?.startsAt.toISOString() ?? null,
  });

  const created = await createRescheduleLink({
    bookingId: booking.id,
    vendorSlug: booking.vendor.slug,
    createdByUserId: "test-script",
  });
  if (!created.ok) {
    console.error("createRescheduleLink failed:", created);
    process.exit(1);
  }

  const sent = await sendRescheduleInviteEmail({
    booking: {
      ...created.booking,
      customerEmail: recipient,
      customerName: created.booking.customerName || "Matthias",
    },
    rawToken: created.rawToken,
    expiresAt: created.expiresAt,
  });

  console.log(
    JSON.stringify(
      {
        sent,
        sentTo: recipient,
        bookingId: booking.id,
        vendor: booking.vendor.slug,
        link: rescheduleMagicLinkUrl(created.rawToken),
        expiresAt: created.expiresAt.toISOString(),
      },
      null,
      2
    )
  );

  await prisma.$disconnect();
  if (!sent) process.exit(1);
}

main().catch(async (err) => {
  console.error(err);
  process.exit(1);
});
