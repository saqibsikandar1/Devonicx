"use client";

import { useEffect, useMemo, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useRouter } from "next/navigation";
import axios from "axios";
import { FaPlus, FaSave, FaTrash, FaHighlighter } from "react-icons/fa";
import Loader, { FitLoader } from "@/app/components/Loader";
import { RootState } from "@/app/store";
import { setAdminR, setFormsR, setUserNameR } from "@/app/store/Global";
import {
  ExpenseRow,
  addMonths,
  currentMonth,
  emptyRow,
  formatAmount,
  monthLabel,
  rowsForNewMonth,
  toNumber,
} from "@/app/functions/officeExpenses";

type TextKey = Exclude<keyof ExpenseRow, "highlight">;

const COLUMNS: { key: TextKey; label: string; numeric?: boolean; width: string }[] = [
  { key: "name", label: "Name", width: "min-w-[160px]" },
  { key: "aka", label: "aka", width: "min-w-[100px]" },
  { key: "designation", label: "Designation", width: "min-w-[110px]" },
  { key: "advance", label: "Advance/Fine/Late", numeric: true, width: "min-w-[120px]" },
  { key: "salary", label: "Salary/ Expense", numeric: true, width: "min-w-[120px]" },
  { key: "commission", label: "Commission/ Extra", numeric: true, width: "min-w-[120px]" },
  { key: "daily", label: "Daily", numeric: true, width: "min-w-[90px]" },
  { key: "total", label: "Total", numeric: true, width: "min-w-[110px]" },
];

const NUMERIC_KEYS = COLUMNS.filter((c) => c.numeric).map((c) => c.key);

export default function OfficeExpenses() {
  const dispatch = useDispatch();
  const router = useRouter();
  const global = useSelector((state: RootState) => state.Global);

  const [verified, setVerified] = useState<boolean | undefined>(undefined);
  const [month, setMonth] = useState<string>(currentMonth());
  const [savedMonths, setSavedMonths] = useState<string[]>([]);
  const [rows, setRows] = useState<ExpenseRow[] | null>(null);
  const [meta, setMeta] = useState<{ updatedBy?: string; updatedAt?: string }>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    document.title = "Office Expenses";
    (async () => {
      try {
        await axios.get("/api/verifyToken");
        const { data } = await axios.get("/api/userDataName");
        dispatch(setFormsR(data.forms));
        dispatch(setUserNameR(data.username));
        dispatch(setAdminR(data.admin));
        if (!data.admin) {
          router.push("/");
          return;
        }
        setVerified(true);
      } catch {
        router.push("/");
        setVerified(false);
      }
    })();
  }, []);

  async function loadMonths() {
    const { data } = await axios.get("/api/officeExpenses");
    setSavedMonths(data.months || []);
  }

  useEffect(() => {
    if (!verified) return;
    (async () => {
      setLoading(true);
      setMessage(null);
      try {
        const [{ data }] = await Promise.all([
          axios.get(`/api/officeExpenses?month=${month}`),
          loadMonths(),
        ]);
        setRows(data.rows);
        setMeta({ updatedBy: data.updatedBy, updatedAt: data.updatedAt });
        setDirty(false);
      } catch {
        setMessage({ ok: false, text: "Could not load this month. Please refresh." });
      } finally {
        setLoading(false);
      }
    })();
  }, [verified, month]);

  // Warn before leaving with unsaved edits.
  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (dirty) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);

  const totals = useMemo(() => {
    const t: Record<string, number> = {};
    NUMERIC_KEYS.forEach((k) => {
      t[k] = (rows || []).reduce((sum, r) => sum + toNumber(r[k]), 0);
    });
    return t;
  }, [rows]);

  const previousMonth = savedMonths.find((m) => m < month);
  const monthOptions = Array.from(
    new Set([month, currentMonth(), addMonths(currentMonth(), 1), ...savedMonths])
  )
    .sort()
    .reverse();

  function changeMonth(next: string) {
    if (!next || next === month) return;
    if (dirty && !confirm("You have unsaved changes. Leave this month without saving?")) return;
    setMonth(next);
  }

  function update(i: number, key: TextKey, value: string) {
    setRows((prev) => prev!.map((r, idx) => (idx === i ? { ...r, [key]: value } : r)));
    setDirty(true);
  }

  function toggleHighlight(i: number) {
    setRows((prev) => prev!.map((r, idx) => (idx === i ? { ...r, highlight: !r.highlight } : r)));
    setDirty(true);
  }

  function removeRow(i: number) {
    const r = rows![i];
    const label = r.name || r.aka || `row ${i + 1}`;
    if (!confirm(`Remove "${label}" from this month?`)) return;
    setRows((prev) => prev!.filter((_, idx) => idx !== i));
    setDirty(true);
  }

  function addRow() {
    setRows((prev) => [...(prev || []), emptyRow()]);
    setDirty(true);
  }

  async function startFromPrevious() {
    if (!previousMonth) return;
    setLoading(true);
    try {
      const { data } = await axios.get(`/api/officeExpenses?month=${previousMonth}`);
      setRows(rowsForNewMonth(data.rows || []));
      setDirty(true);
      setMessage({
        ok: true,
        text: `Copied everything from ${monthLabel(previousMonth)} (cheque status cleared). Click Save when ready.`,
      });
    } catch {
      setMessage({ ok: false, text: "Could not copy the previous month." });
    } finally {
      setLoading(false);
    }
  }

  function startBlank() {
    setRows([emptyRow(), emptyRow(), emptyRow()]);
    setDirty(true);
  }

  async function save() {
    if (!rows) return;
    setSaving(true);
    setMessage(null);
    try {
      const { data } = await axios.post("/api/officeExpenses", { month, rows });
      setMeta({ updatedBy: data.updatedBy, updatedAt: data.updatedAt });
      setDirty(false);
      await loadMonths();
      setMessage({ ok: true, text: `${monthLabel(month)} saved.` });
    } catch {
      setMessage({ ok: false, text: "Save failed. Your changes are still on screen — please try again." });
    } finally {
      setSaving(false);
    }
  }

  if (!verified) {
    return (
      <div className="w-fit m-auto py-24">
        <Loader />
      </div>
    );
  }

  return (
    <div className="w-full h-fit py-[30px] md:py-[50px]">
      <div className="w-[95%] 2xl:w-[87%] mx-auto rounded-[15px] border-[1px] border-color bg-[rgb(250,250,250)] overflow-hidden">
        <div className="w-full border-b-[1px] border-color px-3 md:px-8 py-4 flex flex-wrap gap-3 items-center justify-between">
          <h2 className="text-[16px] md:text-[22px] xl:text-[25px] font-[600] text-main-blue text-[#27416b]">
            Expense {monthLabel(month)}
          </h2>
          <div className="flex flex-wrap items-center gap-2 text-[14px]">
            <label className="font-[500]">Month</label>
            <select
              value={month}
              onChange={(e) => changeMonth(e.target.value)}
              className="border border-color rounded-md px-2 py-1 bg-white"
            >
              {monthOptions.map((m) => (
                <option key={m} value={m}>
                  {monthLabel(m)}
                </option>
              ))}
            </select>
            <span className="text-neutral-500">or open</span>
            <input
              type="month"
              className="border border-color rounded-md px-2 py-1 bg-white"
              onChange={(e) => changeMonth(e.target.value)}
            />
          </div>
        </div>

        <div className="px-3 md:px-8 py-5">
          {message && (
            <p
              className={`mb-4 px-3 py-2 rounded-md text-[14px] ${
                message.ok ? "bg-green-50 text-green-800" : "bg-red-50 text-red-800"
              }`}
            >
              {message.text}
            </p>
          )}

          {loading ? (
            <div className="w-fit m-auto py-10">
              <FitLoader />
            </div>
          ) : rows === null ? (
            <div className="py-10 flex flex-col items-center gap-4 text-center">
              <p className="text-[15px] md:text-[18px] font-[500]">
                There is no expense sheet for {monthLabel(month)} yet.
              </p>
              <div className="flex flex-wrap justify-center gap-3">
                {previousMonth && (
                  <button
                    onClick={startFromPrevious}
                    className="px-4 py-2 rounded-lg bg-[#27416b] text-white hover:opacity-90"
                  >
                    Start from {monthLabel(previousMonth)}
                  </button>
                )}
                <button
                  onClick={startBlank}
                  className="px-4 py-2 rounded-lg border border-[#27416b] text-[#27416b] hover:bg-white"
                >
                  Start blank
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="w-full overflow-auto border border-color rounded-lg bg-white">
                <table className="w-full text-[13px] md:text-[14px] border-collapse">
                  <thead>
                    <tr className="bg-[#f5a623] text-black">
                      <th className="px-2 py-2 border border-color w-[40px]">#</th>
                      {COLUMNS.map((c) => (
                        <th key={c.key} className={`px-2 py-2 border border-color font-[700] ${c.width}`}>
                          {c.label}
                        </th>
                      ))}
                      <th className="px-2 py-2 border border-color min-w-[110px]">Cheque</th>
                      <th className="px-2 py-2 border border-color w-[80px]"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r, i) => (
                      <tr key={i} className="hover:bg-neutral-50">
                        <td className="px-2 border border-color text-center text-neutral-500">{i + 1}</td>
                        {COLUMNS.map((c) => (
                          <td
                            key={c.key}
                            className={`border border-color p-0 ${
                              c.key === "total" && r.highlight ? "bg-yellow-300" : ""
                            }`}
                          >
                            <input
                              value={r[c.key]}
                              inputMode={c.numeric ? "decimal" : undefined}
                              onChange={(e) => update(i, c.key, e.target.value)}
                              className={`w-full px-2 py-1.5 bg-transparent outline-none focus:bg-blue-50 ${
                                c.numeric ? "text-right font-[600]" : ""
                              }`}
                            />
                          </td>
                        ))}
                        <td className="border border-color p-0">
                          <select
                            value={r.cheque}
                            onChange={(e) => update(i, "cheque", e.target.value)}
                            className={`w-full px-1 py-1.5 bg-transparent outline-none ${
                              r.cheque === "CLEAR"
                                ? "text-green-700 font-[600]"
                                : r.cheque === "PENDING"
                                ? "text-red-700 font-[600]"
                                : ""
                            }`}
                          >
                            <option value="">—</option>
                            <option value="CLEAR">CLEAR</option>
                            <option value="PENDING">PENDING</option>
                          </select>
                        </td>
                        <td className="border border-color px-2">
                          <div className="flex items-center justify-center gap-3">
                            <button
                              title="Highlight total"
                              onClick={() => toggleHighlight(i)}
                              className={r.highlight ? "text-yellow-500" : "text-neutral-400 hover:text-yellow-500"}
                            >
                              <FaHighlighter />
                            </button>
                            <button
                              title="Remove row"
                              onClick={() => removeRow(i)}
                              className="text-neutral-400 hover:text-red-600"
                            >
                              <FaTrash />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="bg-neutral-100 font-[700]">
                      <td className="border border-color"></td>
                      <td className="border border-color px-2 py-2" colSpan={3}>
                        Total
                      </td>
                      {NUMERIC_KEYS.map((k) => (
                        <td key={k} className="border border-color px-2 py-2 text-right">
                          {formatAmount(totals[k])}
                        </td>
                      ))}
                      <td className="border border-color" colSpan={2}></td>
                    </tr>
                  </tfoot>
                </table>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 mt-4">
                <button
                  onClick={addRow}
                  className="flex items-center gap-2 px-4 py-2 rounded-lg border border-[#27416b] text-[#27416b] hover:bg-white"
                >
                  <FaPlus /> Add row
                </button>
                <div className="flex flex-wrap items-center gap-3">
                  <span className="text-[13px] text-neutral-500">
                    {dirty
                      ? "Unsaved changes"
                      : meta.updatedAt
                      ? /^(Copied|Imported)/.test(meta.updatedBy || "")
                        ? `${meta.updatedBy} on ${new Date(meta.updatedAt).toLocaleString()}`
                        : `Last saved by ${meta.updatedBy || "—"} on ${new Date(meta.updatedAt).toLocaleString()}`
                      : ""}
                  </span>
                  <button
                    onClick={save}
                    disabled={saving || !dirty}
                    className={`flex items-center gap-2 px-5 py-2 rounded-lg text-white ${
                      saving || !dirty ? "bg-gray-400" : "bg-[#28a745] hover:opacity-90"
                    }`}
                  >
                    <FaSave /> {saving ? "Saving..." : "Save"}
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
