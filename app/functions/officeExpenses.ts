// Shared types and helpers for the monthly Office Expenses sheet.

export type ExpenseRow = {
  name: string;
  aka: string;
  designation: string;
  advance: string; // Advance / Fine / Late (deduction)
  salary: string; // Salary / Expense
  commission: string; // Commission / Extra
  daily: string;
  total: string; // amount actually paid, entered by hand like the sheet
  cheque: string; // "", "CLEAR" or "PENDING"
  highlight: boolean;
};

export const emptyRow = (): ExpenseRow => ({
  name: "",
  aka: "",
  designation: "",
  advance: "",
  salary: "",
  commission: "",
  daily: "",
  total: "",
  cheque: "",
  highlight: false,
});

export const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

export function toNumber(value: string | number | undefined | null): number {
  if (value === undefined || value === null) return 0;
  const n = Number(String(value).replace(/[^0-9.\-]/g, ""));
  return Number.isFinite(n) ? n : 0;
}

export function formatAmount(n: number): string {
  return n.toLocaleString("en-US", { maximumFractionDigits: 2 });
}

export function monthLabel(month: string): string {
  const [y, m] = month.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
  });
}

export function currentMonth(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export function sanitizeRows(rows: unknown): ExpenseRow[] {
  if (!Array.isArray(rows)) return [];
  return rows.slice(0, 500).map((r: any) => {
    const base = emptyRow();
    (Object.keys(base) as (keyof ExpenseRow)[]).forEach((k) => {
      if (k === "highlight") base.highlight = Boolean(r?.highlight);
      else base[k] = String(r?.[k] ?? "").slice(0, 200);
    });
    return base;
  });
}

// Starting sheet for a new month: an exact copy of the previous month,
// except cheque status and highlights, since nothing is paid yet.
export function rowsForNewMonth(previous: ExpenseRow[]): ExpenseRow[] {
  return previous.map((r) => ({ ...r, cheque: "", highlight: false }));
}

export function addMonths(month: string, n: number): string {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(y, m - 1 + n, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

const row = (
  name: string,
  aka: string,
  designation: string,
  salary: number,
  commission: number | "",
  daily: number | "",
  total: number | "",
  cheque: string,
  highlight = false
): ExpenseRow => ({
  name,
  aka,
  designation,
  advance: "",
  salary: String(salary),
  commission: String(commission),
  daily: String(daily),
  total: String(total),
  cheque,
  highlight,
});

// "Expense December 2026" sheet, as provided.
export const DECEMBER_2026: ExpenseRow[] = [
  row("Shahbaz", "John", "Dialer", 47000, 38600, "", 70600, "CLEAR"),
  row("Momin", "Tom", "Dialer", 50000, 10600, 2500, 58100, "CLEAR"),
  row("Sammer", "James", "Dialer", 45000, 12900, 2500, 50400, "CLEAR"),
  row("Eddie", "", "", 55000, 10000, 2500, 62500, "CLEAR"),
  row("liza", "liza", "", 70000, 35000, 2500, 35792, ""),
  row("Sarfaraz ahmad", "Frank", "", 65000, "", 2500, 37700, "CLEAR", true),
  row("Maddy", "Maddy", "", 60000, "", 2500, 47000, ""),
  row("hamza", "Roman", "", 60000, "", 2500, 51700, "CLEAR"),
  row("", "Brian", "", 45000, "", 2500, 32280, ""),
  row("Committee", "", "", 20000, "", "", 20000, "CLEAR"),
  row("bilal", "", "SEO", 45000, "", "", 45000, ""),
  row("Muhammad Naeem", "Gary", "", 75000, 6900, 2500, 25000, "CLEAR"),
  row("Faizan", "Mark", "", 60000, 7000, 2500, 50500, "CLEAR"),
  row("Abdul Moiz", "alex", "", 35000, "", "", 35000, ""),
  row("Azam", "", "Office boy", 24000, "", "", 34000, ""),
  row("Sharoon", "Paul", "Closer", 150000, 92125, 2500, 239600, "CLEAR"),
  row("Zack", "", "Closer", 125000, 55680, 2500, 128180, "CLEAR"),
  row("Rent", "", "", 55000, "", "", 55000, "CLEAR"),
  row("milk", "", "", 10000, "", "", 10000, "CLEAR"),
  row("Food", "", "", 50000, "", "", 50000, "CLEAR"),
  row("Internet", "", "", 10000, "", "", 10000, "CLEAR"),
  row("Lesco", "", "", 55000, "", "", 27346, "CLEAR"),
  row("Junaid Developer", "", "", 20000, "", "", 20000, "CLEAR"),
  row("Content Writer", "", "", 10000, "", "", "", ""),
  row("Nouman", "", "", 100000, "", "", 90000, ""),
  row("Saqib", "", "", 100000, "", "", 100000, "CLEAR"),
];
