import { NextResponse } from "next/server";
import prisma from "@/app/server/prisma";
import { getCurrentUser } from "@/app/server/currentUser";
import {
  DECEMBER_2026,
  MONTH_RE,
  addMonths,
  currentMonth,
  monthLabel,
  rowsForNewMonth,
  sanitizeRows,
} from "@/app/functions/officeExpenses";

export const dynamic = "force-dynamic";

// The table is created on first use, so no manual database step is needed
// after deploying. December 2026 is loaded from the original sheet.
let ready: Promise<void> | null = null;
function ensureTable() {
  if (!ready) {
    ready = (async () => {
      await prisma.$executeRawUnsafe(`
        CREATE TABLE IF NOT EXISTS \`officeExpenses\` (
          \`id\` INTEGER NOT NULL AUTO_INCREMENT,
          \`month\` VARCHAR(7) NOT NULL,
          \`data\` LONGTEXT NOT NULL,
          \`updatedBy\` VARCHAR(191) NOT NULL DEFAULT '',
          \`updatedAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
          UNIQUE INDEX \`officeExpenses_month_key\`(\`month\`),
          PRIMARY KEY (\`id\`)
        ) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
      const existing = await prisma.officeExpenses.findUnique({
        where: { month: "2026-12" },
      });
      if (!existing) {
        await prisma.officeExpenses
          .create({
            data: {
              month: "2026-12",
              data: JSON.stringify(DECEMBER_2026),
              updatedBy: "Imported from sheet",
            },
          })
          .catch(() => {}); // another request may have inserted it first
      }
    })().catch((err) => {
      ready = null;
      throw err;
    });
  }
  return ready;
}

async function requireAdmin() {
  const user = await getCurrentUser();
  return user && user.admin ? user : null;
}

// GET /api/officeExpenses            -> list of saved months
// GET /api/officeExpenses?month=YYYY-MM -> that month's sheet (rows: null if none)
export async function GET(req: Request) {
  const user = await requireAdmin();
  if (!user) {
    return NextResponse.json({ error: "Not allowed" }, { status: 403 });
  }
  try {
    await ensureTable();
    const month = new URL(req.url).searchParams.get("month");
    if (!month) {
      const list = await prisma.officeExpenses.findMany({
        select: { month: true },
        orderBy: { month: "desc" },
      });
      return NextResponse.json({ months: list.map((m) => m.month) });
    }
    if (!MONTH_RE.test(month)) {
      return NextResponse.json({ error: "Invalid month" }, { status: 400 });
    }
    let record = await prisma.officeExpenses.findUnique({ where: { month } });
    // A month that hasn't been started yet (up to next month) is created
    // automatically as a copy of the latest earlier month.
    if (!record && month <= addMonths(currentMonth(), 1)) {
      const previous = await prisma.officeExpenses.findFirst({
        where: { month: { lt: month } },
        orderBy: { month: "desc" },
      });
      if (previous) {
        const rows = rowsForNewMonth(sanitizeRows(JSON.parse(previous.data)));
        await prisma.officeExpenses
          .create({
            data: {
              month,
              data: JSON.stringify(rows),
              updatedBy: `Copied from ${monthLabel(previous.month)}`,
            },
          })
          .catch(() => {}); // created by a parallel request
        record = await prisma.officeExpenses.findUnique({ where: { month } });
      }
    }
    if (!record) return NextResponse.json({ month, rows: null });
    return NextResponse.json({
      month,
      rows: sanitizeRows(JSON.parse(record.data)),
      updatedBy: record.updatedBy,
      updatedAt: record.updatedAt,
    });
  } catch (err) {
    console.log(err);
    return NextResponse.json({ error: "Could not load expenses" }, { status: 500 });
  }
}

// POST { month: "YYYY-MM", rows: ExpenseRow[] } -> create or replace that month
export async function POST(req: Request) {
  const user = await requireAdmin();
  if (!user) {
    return NextResponse.json({ error: "Not allowed" }, { status: 403 });
  }
  try {
    await ensureTable();
    const { month, rows } = await req.json();
    if (typeof month !== "string" || !MONTH_RE.test(month)) {
      return NextResponse.json({ error: "Invalid month" }, { status: 400 });
    }
    const data = JSON.stringify(sanitizeRows(rows));
    const saved = await prisma.officeExpenses.upsert({
      where: { month },
      create: { month, data, updatedBy: user.username },
      update: { data, updatedBy: user.username },
    });
    return NextResponse.json({
      result: "saved",
      updatedBy: saved.updatedBy,
      updatedAt: saved.updatedAt,
    });
  } catch (err) {
    console.log(err);
    return NextResponse.json({ error: "Could not save expenses" }, { status: 500 });
  }
}
