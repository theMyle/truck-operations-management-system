"use client";

import { useCallback, useState } from "react";
import { notifications } from "@mantine/notifications";
import type {
  FleetTotals,
  TruckBreakdownData,
  TruckMonthlySummary,
  YearlyTrendGroup,
} from "@/lib/utils/truckPerformance";

const COMPANY_TITLE = "KRISDOMINGO TRUCKING SERVICES OPC";
const CURRENCY_FMT = '"₱"#,##0.00;("₱"#,##0.00);"₱"0.00';

function fmtPdfPhp(val: number): string {
  const abs = Math.abs(val).toLocaleString("en-PH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return val < 0 ? `-PHP ${abs}` : `PHP ${abs}`;
}

function statusLabel(status: TruckMonthlySummary["status"]): string {
  if (status === "hit") return "Hit Break-Even";
  if (status === "short") return "Short";
  return "Not Set";
}

function safeSlug(str: string): string {
  return str
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function safeSheetName(name: string): string {
  return name.replace(/[:\\/?*[\]]/g, "-").slice(0, 31);
}

interface JsPDFWithAutoTable {
  lastAutoTable?: { finalY: number };
}

export function useTruckPerformanceExport() {
  const [exporting, setExporting] = useState(false);

  /* ── FLEET EXCEL ── */
  const exportFleetXlsx = useCallback(
    async (
      trucks: TruckMonthlySummary[],
      totals: FleetTotals,
      yearlyTrends: YearlyTrendGroup[],
      periodLabel: string,
      periodSlug: string
    ) => {
      if (trucks.length === 0) {
        notifications.show({
          title: "No Data",
          message: "No truck performance records to export.",
          color: "orange",
        });
        return;
      }

      setExporting(true);
      const toastId = notifications.show({
        loading: true,
        title: "Exporting Excel",
        message: "Generating Fleet Truck Performance workbook...",
        autoClose: false,
        withCloseButton: false,
      });

      try {
        const XLSX = await import("xlsx-js-style");
        const wb = XLSX.utils.book_new();

        const thinBorder = {
          top: { style: "thin", color: { rgb: "CBD5E1" } },
          bottom: { style: "thin", color: { rgb: "CBD5E1" } },
          left: { style: "thin", color: { rgb: "CBD5E1" } },
          right: { style: "thin", color: { rgb: "CBD5E1" } },
        };

        const titleStyle = {
          font: { name: "Calibri", sz: 13, bold: true, color: { rgb: "1E3A8A" } },
        };
        const subStyle = {
          font: { name: "Calibri", sz: 10, color: { rgb: "475569" } },
        };
        const headerStyle = {
          font: { name: "Calibri", sz: 10, bold: true, color: { rgb: "FFFFFF" } },
          fill: { fgColor: { rgb: "1E3A8A" } },
          alignment: { horizontal: "center", vertical: "center" },
          border: thinBorder,
        };

        // Sheet 1: Fleet Summary
        const headers = [
          "Plate #",
          "Fleet Type",
          "Trips",
          "Gross Income",
          "Trip Expenses",
          "PMS Cost",
          "Total Expenses",
          "Net Profit",
          "Break-Even Target",
          "Variance",
          "Progress",
          "Status",
        ];

        const currencyCols = new Set([3, 4, 5, 6, 7, 8, 9]);
        const ws: Record<string, unknown> = {};
        const setCell = (
          r: number,
          c: number,
          v: string | number,
          s?: Record<string, unknown>
        ) => {
          const ref = XLSX.utils.encode_cell({ r, c });
          ws[ref] = {
            v,
            t: typeof v === "number" ? "n" : "s",
            ...(s ? { s } : {}),
          };
        };

        setCell(0, 0, `${COMPANY_TITLE} — Truck Performance & Break-Even`, titleStyle);
        setCell(1, 0, `Period: ${periodLabel} · Generated: ${new Date().toLocaleString("en-PH")}`, subStyle);

        const headerRow = 3;
        headers.forEach((h, c) => setCell(headerRow, c, h, headerStyle));

        trucks.forEach((t, idx) => {
          const r = headerRow + 1 + idx;
          const rowBg = idx % 2 === 1 ? "F8FAFC" : "FFFFFF";
          const values: (string | number)[] = [
            t.plateNumber,
            t.fleetType,
            t.tripCount,
            t.grossIncome,
            t.tripExpensesTotal,
            t.pmsCost,
            t.totalExpenses,
            t.netProfit,
            t.breakevenTarget,
            t.breakevenTarget > 0 ? t.variance : 0,
            t.breakevenTarget > 0 ? t.progressPct / 100 : 0,
            statusLabel(t.status),
          ];

          values.forEach((v, c) => {
            const isNetNeg = c === 7 && t.netProfit < 0;
            const isStatusHit = c === 11 && t.status === "hit";
            const isStatusShort = c === 11 && t.status === "short";

            setCell(r, c, v, {
              font: {
                name: "Calibri",
                sz: 10,
                bold: c === 0 || c === 7 || c === 11,
                color: {
                  rgb: isNetNeg || isStatusShort
                    ? "B91C1C"
                    : isStatusHit
                      ? "15803D"
                      : "1E293B",
                },
              },
              fill: { fgColor: { rgb: rowBg } },
              alignment: {
                horizontal: currencyCols.has(c) || c === 10
                  ? "right"
                  : c === 2 || c === 11
                    ? "center"
                    : "left",
                vertical: "center",
              },
              border: thinBorder,
              ...(currencyCols.has(c) ? { numFmt: CURRENCY_FMT } : {}),
              ...(c === 10 ? { numFmt: "0.0%" } : {}),
            });
          });
        });

        const totalRowIdx = headerRow + 1 + trucks.length;
        const totalBreakeven = trucks.reduce((s, t) => s + t.breakevenTarget, 0);
        const totalValues: (string | number)[] = [
          `TOTAL (${totals.truckCount} Trucks)`,
          "",
          totals.totalTrips,
          totals.totalGrossIncome,
          totals.totalTripExpenses,
          totals.totalPmsCost,
          totals.totalExpenses,
          totals.totalNetProfit,
          totalBreakeven,
          totalBreakeven > 0 ? totals.totalNetProfit - totalBreakeven : 0,
          totalBreakeven > 0 ? Math.max(0, totals.totalNetProfit / totalBreakeven) : 0,
          `${totals.trucksHitBreakeven}/${totals.trucksWithTarget} Hit`,
        ];

        totalValues.forEach((v, c) => {
          setCell(totalRowIdx, c, v, {
            font: { name: "Calibri", sz: 10, bold: true, color: { rgb: "1E3A8A" } },
            fill: { fgColor: { rgb: "EFF6FF" } },
            alignment: {
              horizontal: currencyCols.has(c) || c === 10
                ? "right"
                : c === 2 || c === 11
                  ? "center"
                  : "left",
              vertical: "center",
            },
            border: {
              top: { style: "medium", color: { rgb: "1E3A8A" } },
              bottom: { style: "double", color: { rgb: "1E3A8A" } },
              left: thinBorder.left,
              right: thinBorder.right,
            },
            ...(currencyCols.has(c) ? { numFmt: CURRENCY_FMT } : {}),
            ...(c === 10 ? { numFmt: "0.0%" } : {}),
          });
        });

        ws["!ref"] = XLSX.utils.encode_range(
          { r: 0, c: 0 },
          { r: totalRowIdx, c: headers.length - 1 }
        );
        ws["!merges"] = [
          { s: { r: 0, c: 0 }, e: { r: 0, c: headers.length - 1 } },
          { s: { r: 1, c: 0 }, e: { r: 1, c: headers.length - 1 } },
        ];
        ws["!cols"] = [
          { wch: 16 },
          { wch: 12 },
          { wch: 8 },
          { wch: 16 },
          { wch: 16 },
          { wch: 14 },
          { wch: 16 },
          { wch: 16 },
          { wch: 17 },
          { wch: 16 },
          { wch: 11 },
          { wch: 16 },
        ];

        XLSX.utils.book_append_sheet(wb, ws, safeSheetName("Fleet Summary"));

        // Sheet 2: Yearly Monthly Trends
        const flatTrend = yearlyTrends.flatMap((g) =>
          g.months.map((m) => ({ ...m, fullLabel: `${m.label} ${g.year}` }))
        );
        if (flatTrend.length > 0) {
          const trendWs: Record<string, unknown> = {};
          const setTrendCell = (
            r: number,
            c: number,
            v: string | number,
            s?: Record<string, unknown>
          ) => {
            const ref = XLSX.utils.encode_cell({ r, c });
            trendWs[ref] = {
              v,
              t: typeof v === "number" ? "n" : "s",
              ...(s ? { s } : {}),
            };
          };

          const trendHeaders = [
            "Month",
            "Trips",
            "Gross Income",
            "Total Expenses",
            "PMS Cost",
            "Net Profit",
          ];
          setTrendCell(0, 0, `Fleet Monthly Trends (${yearlyTrends.map((g) => g.year).join(", ")})`, titleStyle);
          trendHeaders.forEach((h, c) => setTrendCell(2, c, h, headerStyle));

          flatTrend.forEach((pt, idx) => {
            const r = 3 + idx;
            const vals: (string | number)[] = [
              pt.fullLabel,
              pt.tripCount,
              pt.grossIncome,
              pt.totalExpenses,
              pt.pmsCost,
              pt.netProfit,
            ];
            vals.forEach((v, c) => {
              setTrendCell(r, c, v, {
                font: { name: "Calibri", sz: 10, bold: c === 5, color: { rgb: "1E293B" } },
                alignment: { horizontal: c >= 2 ? "right" : c === 1 ? "center" : "left" },
                border: thinBorder,
                ...(c >= 2 ? { numFmt: CURRENCY_FMT } : {}),
              });
            });
          });

          trendWs["!ref"] = XLSX.utils.encode_range(
            { r: 0, c: 0 },
            { r: 2 + flatTrend.length, c: trendHeaders.length - 1 }
          );
          trendWs["!cols"] = [
            { wch: 14 },
            { wch: 9 },
            { wch: 16 },
            { wch: 16 },
            { wch: 14 },
            { wch: 16 },
          ];
          XLSX.utils.book_append_sheet(wb, trendWs, safeSheetName("Monthly Trends"));
        }

        XLSX.writeFile(wb, `truck-performance-fleet-${periodSlug}.xlsx`);

        notifications.update({
          id: toastId,
          loading: false,
          title: "Excel Exported",
          message: `Downloaded truck-performance-fleet-${periodSlug}.xlsx`,
          color: "teal",
          autoClose: 3500,
        });
      } catch (err) {
        console.error("exportFleetXlsx error:", err);
        notifications.update({
          id: toastId,
          loading: false,
          title: "Export Failed",
          message: "Could not generate Fleet Excel report.",
          color: "red",
          autoClose: 4000,
        });
      } finally {
        setExporting(false);
      }
    },
    []
  );

  /* ── FLEET PDF ── */
  const exportFleetPdf = useCallback(
    async (
      trucks: TruckMonthlySummary[],
      totals: FleetTotals,
      periodLabel: string,
      periodSlug: string
    ) => {
      if (trucks.length === 0) {
        notifications.show({
          title: "No Data",
          message: "No truck performance records to export.",
          color: "orange",
        });
        return;
      }

      setExporting(true);
      const toastId = notifications.show({
        loading: true,
        title: "Exporting PDF",
        message: "Generating Fleet Truck Performance PDF...",
        autoClose: false,
        withCloseButton: false,
      });

      try {
        const [{ default: jsPDF }, { default: autoTable }] = await Promise.all([
          import("jspdf"),
          import("jspdf-autotable"),
        ]);

        const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });

        // Header banner
        doc.setFillColor(30, 41, 59);
        doc.rect(0, 0, 297, 24, "F");
        doc.setTextColor(255, 255, 255);
        doc.setFont("helvetica", "bold");
        doc.setFontSize(13);
        doc.text(`${COMPANY_TITLE} - TRUCK PERFORMANCE & BREAK-EVEN`, 14, 11);
        doc.setFont("helvetica", "normal");
        doc.setFontSize(9);
        doc.text(
          `Period: ${periodLabel}  |  Generated: ${new Date().toLocaleString("en-PH")}`,
          14,
          18
        );

        // Summary strip
        doc.setFillColor(248, 250, 252);
        doc.setDrawColor(203, 213, 225);
        doc.roundedRect(14, 28, 269, 14, 2, 2, "FD");
        doc.setTextColor(30, 41, 59);
        doc.setFont("helvetica", "bold");
        doc.setFontSize(8.5);
        doc.text(`Gross Income: ${fmtPdfPhp(totals.totalGrossIncome)}`, 18, 36.5);
        doc.text(`Total Expenses: ${fmtPdfPhp(totals.totalExpenses)}`, 92, 36.5);
        doc.text(`Net Profit: ${fmtPdfPhp(totals.totalNetProfit)}`, 166, 36.5);
        doc.text(
          `Break-Even Hit: ${totals.trucksHitBreakeven} / ${totals.trucksWithTarget} Trucks`,
          232,
          36.5
        );

        const body = trucks.map((t) => [
          t.plateNumber,
          t.fleetType,
          String(t.tripCount),
          fmtPdfPhp(t.grossIncome),
          fmtPdfPhp(t.tripExpensesTotal),
          fmtPdfPhp(t.pmsCost),
          fmtPdfPhp(t.netProfit),
          t.breakevenTarget > 0 ? fmtPdfPhp(t.breakevenTarget) : "Not Set",
          t.breakevenTarget > 0 ? `${t.progressPct.toFixed(1)}%` : "-",
          statusLabel(t.status),
        ]);

        const totalBreakeven = trucks.reduce((s, t) => s + t.breakevenTarget, 0);

        autoTable(doc, {
          startY: 46,
          head: [
            [
              "Plate #",
              "Fleet",
              "Trips",
              "Gross Income",
              "Trip Exp.",
              "PMS Cost",
              "Net Profit",
              "Break-Even",
              "Progress",
              "Status",
            ],
          ],
          body,
          foot: [
            [
              `TOTAL (${totals.truckCount})`,
              "",
              String(totals.totalTrips),
              fmtPdfPhp(totals.totalGrossIncome),
              fmtPdfPhp(totals.totalTripExpenses),
              fmtPdfPhp(totals.totalPmsCost),
              fmtPdfPhp(totals.totalNetProfit),
              totalBreakeven > 0 ? fmtPdfPhp(totalBreakeven) : "-",
              "",
              `${totals.trucksHitBreakeven}/${totals.trucksWithTarget} Hit`,
            ],
          ],
          theme: "grid",
          styles: { fontSize: 7.5, cellPadding: 2, textColor: [30, 41, 59] },
          headStyles: {
            fillColor: [30, 58, 138],
            textColor: [255, 255, 255],
            fontStyle: "bold",
          },
          footStyles: {
            fillColor: [239, 246, 255],
            textColor: [30, 58, 138],
            fontStyle: "bold",
          },
          alternateRowStyles: { fillColor: [248, 250, 252] },
          columnStyles: {
            0: { fontStyle: "bold" },
            2: { halign: "center" },
            3: { halign: "right" },
            4: { halign: "right" },
            5: { halign: "right" },
            6: { halign: "right", fontStyle: "bold" },
            7: { halign: "right" },
            8: { halign: "right" },
            9: { halign: "center", fontStyle: "bold" },
          },
          didParseCell: (data) => {
            if (data.section === "foot" || data.section === "head") {
              if (data.column.index === 2 || data.column.index === 9) {
                data.cell.styles.halign = "center";
              } else if (data.column.index >= 3 && data.column.index <= 8) {
                data.cell.styles.halign = "right";
              }
              return;
            }
            if (data.section !== "body") return;
            const row = trucks[data.row.index];
            if (!row) return;
            if (data.column.index === 6) {
              data.cell.styles.textColor =
                row.netProfit < 0 ? [185, 28, 28] : [21, 128, 61];
            }
            if (data.column.index === 9) {
              if (row.status === "hit") data.cell.styles.textColor = [21, 128, 61];
              else if (row.status === "short") data.cell.styles.textColor = [185, 28, 28];
              else data.cell.styles.textColor = [100, 116, 139];
            }
          },
        });

        doc.save(`truck-performance-fleet-${periodSlug}.pdf`);

        notifications.update({
          id: toastId,
          loading: false,
          title: "PDF Exported",
          message: `Downloaded truck-performance-fleet-${periodSlug}.pdf`,
          color: "teal",
          autoClose: 3500,
        });
      } catch (err) {
        console.error("exportFleetPdf error:", err);
        notifications.update({
          id: toastId,
          loading: false,
          title: "Export Failed",
          message: "Could not generate Fleet PDF report.",
          color: "red",
          autoClose: 4000,
        });
      } finally {
        setExporting(false);
      }
    },
    []
  );

  /* ── PER-TRUCK EXCEL ── */
  const exportTruckXlsx = useCallback(
    async (
      breakdown: TruckBreakdownData,
      periodLabel: string,
      periodSlug: string
    ) => {
      setExporting(true);
      const { summary, trips, yearlyTrends } = breakdown;
      const plateSlug = safeSlug(summary.plateNumber);

      const toastId = notifications.show({
        loading: true,
        title: "Exporting Truck Excel",
        message: `Generating report for ${summary.plateNumber}...`,
        autoClose: false,
        withCloseButton: false,
      });

      try {
        const XLSX = await import("xlsx-js-style");
        const wb = XLSX.utils.book_new();

        const thinBorder = {
          top: { style: "thin", color: { rgb: "CBD5E1" } },
          bottom: { style: "thin", color: { rgb: "CBD5E1" } },
          left: { style: "thin", color: { rgb: "CBD5E1" } },
          right: { style: "thin", color: { rgb: "CBD5E1" } },
        };
        const titleStyle = {
          font: { name: "Calibri", sz: 13, bold: true, color: { rgb: "1E3A8A" } },
        };
        const headerStyle = {
          font: { name: "Calibri", sz: 10, bold: true, color: { rgb: "FFFFFF" } },
          fill: { fgColor: { rgb: "1E3A8A" } },
          alignment: { horizontal: "center", vertical: "center" },
          border: thinBorder,
        };

        // Sheet 1: Summary
        const sumWs: Record<string, unknown> = {};
        const setSum = (r: number, c: number, v: string | number, s?: Record<string, unknown>) => {
          const ref = XLSX.utils.encode_cell({ r, c });
          sumWs[ref] = { v, t: typeof v === "number" ? "n" : "s", ...(s ? { s } : {}) };
        };

        setSum(0, 0, `${COMPANY_TITLE} — Truck Performance Summary`, titleStyle);
        setSum(1, 0, `Plate #: ${summary.plateNumber} (${summary.fleetType}) · Period: ${periodLabel}`);

        const summaryRows: [string, string | number, boolean][] = [
          ["Trips Completed", summary.tripCount, false],
          ["Gross Income", summary.grossIncome, true],
          ["Fuel & RFID", summary.fuelAndRfid, true],
          ["Driver & Helper Rates", summary.crewCost, true],
          ["Other Trip Expenses (excl. Cash Advance)", summary.otherExpenses, true],
          ["PMS / Maintenance Cost", summary.pmsCost, true],
          ["Total Expenses", summary.totalExpenses, true],
          ["Net Operating Profit", summary.netProfit, true],
          ["Monthly Break-Even Target", summary.breakevenTarget, true],
          ["Variance vs Break-Even", summary.breakevenTarget > 0 ? summary.variance : 0, true],
          ["Break-Even Status", statusLabel(summary.status), false],
        ];

        setSum(3, 0, "Metric", headerStyle);
        setSum(3, 1, "Value", headerStyle);
        summaryRows.forEach(([label, val, isCurr], idx) => {
          const r = 4 + idx;
          const bold = label === "Net Operating Profit" || label === "Break-Even Status";
          setSum(r, 0, label, {
            font: { name: "Calibri", sz: 10, bold, color: { rgb: "1E293B" } },
            border: thinBorder,
          });
          setSum(r, 1, val, {
            font: { name: "Calibri", sz: 10, bold, color: { rgb: "1E293B" } },
            alignment: { horizontal: typeof val === "number" ? "right" : "center" },
            border: thinBorder,
            ...(isCurr ? { numFmt: CURRENCY_FMT } : {}),
          });
        });

        sumWs["!ref"] = XLSX.utils.encode_range({ r: 0, c: 0 }, { r: 3 + summaryRows.length, c: 1 });
        sumWs["!cols"] = [{ wch: 38 }, { wch: 20 }];
        XLSX.utils.book_append_sheet(wb, sumWs, safeSheetName("Summary"));

        // Sheet 2: Trip Breakdown
        const tripWs: Record<string, unknown> = {};
        const setTrip = (r: number, c: number, v: string | number, s?: Record<string, unknown>) => {
          const ref = XLSX.utils.encode_cell({ r, c });
          tripWs[ref] = { v, t: typeof v === "number" ? "n" : "s", ...(s ? { s } : {}) };
        };

        const tripHeaders = [
          "Pickup Date",
          "Client",
          "Route",
          "Booking / DR #",
          "Income",
          "Fuel & RFID",
          "Crew Cost",
          "Other Exp.",
          "Total Expense",
          "Net Profit",
        ];
        setTrip(0, 0, `${summary.plateNumber} — Per-Trip Breakdown (${periodLabel})`, titleStyle);
        tripHeaders.forEach((h, c) => setTrip(2, c, h, headerStyle));

        trips.forEach((tr, idx) => {
          const r = 3 + idx;
          const vals: (string | number)[] = [
            tr.pickupDate,
            tr.clientName,
            tr.ruta,
            tr.bookingDRNo || "—",
            tr.grossIncome,
            tr.fuelAndRfid,
            tr.crewCost,
            tr.otherExpenses,
            tr.totalExpense,
            tr.netProfit,
          ];
          vals.forEach((v, c) => {
            setTrip(r, c, v, {
              font: {
                name: "Calibri",
                sz: 10,
                bold: c === 9,
                color: { rgb: c === 9 && tr.netProfit < 0 ? "B91C1C" : "1E293B" },
              },
              alignment: { horizontal: c >= 4 ? "right" : "left" },
              border: thinBorder,
              ...(c >= 4 ? { numFmt: CURRENCY_FMT } : {}),
            });
          });
        });

        const totalTripRow = 3 + trips.length;
        const tripTotalVals: (string | number)[] = [
          `TOTAL (${trips.length} Trips)`,
          "",
          "",
          "",
          summary.grossIncome,
          summary.fuelAndRfid,
          summary.crewCost,
          summary.otherExpenses,
          summary.tripExpensesTotal,
          summary.grossIncome - summary.tripExpensesTotal,
        ];
        tripTotalVals.forEach((v, c) => {
          setTrip(totalTripRow, c, v, {
            font: { name: "Calibri", sz: 10, bold: true, color: { rgb: "1E3A8A" } },
            fill: { fgColor: { rgb: "EFF6FF" } },
            alignment: { horizontal: c >= 4 ? "right" : "left" },
            border: {
              top: { style: "medium", color: { rgb: "1E3A8A" } },
              bottom: { style: "double", color: { rgb: "1E3A8A" } },
              left: thinBorder.left,
              right: thinBorder.right,
            },
            ...(c >= 4 ? { numFmt: CURRENCY_FMT } : {}),
          });
        });

        tripWs["!ref"] = XLSX.utils.encode_range(
          { r: 0, c: 0 },
          { r: totalTripRow, c: tripHeaders.length - 1 }
        );
        tripWs["!cols"] = [
          { wch: 13 },
          { wch: 22 },
          { wch: 26 },
          { wch: 16 },
          { wch: 14 },
          { wch: 14 },
          { wch: 14 },
          { wch: 14 },
          { wch: 15 },
          { wch: 15 },
        ];
        XLSX.utils.book_append_sheet(wb, tripWs, safeSheetName("Trip Breakdown"));

        // Sheet 3: Yearly Monthly Trends
        const flatTruckTrend = yearlyTrends.flatMap((g) =>
          g.months.map((m) => ({ ...m, fullLabel: `${m.label} ${g.year}` }))
        );
        if (flatTruckTrend.length > 0) {
          const trWs: Record<string, unknown> = {};
          const setTr = (r: number, c: number, v: string | number, s?: Record<string, unknown>) => {
            const ref = XLSX.utils.encode_cell({ r, c });
            trWs[ref] = { v, t: typeof v === "number" ? "n" : "s", ...(s ? { s } : {}) };
          };
          const trHeaders = ["Month", "Trips", "Gross Income", "Total Expenses", "PMS Cost", "Net Profit", "Break-Even"];
          setTr(0, 0, `${summary.plateNumber} — Yearly Monthly Trends`, titleStyle);
          trHeaders.forEach((h, c) => setTr(2, c, h, headerStyle));
          flatTruckTrend.forEach((pt, idx) => {
            const r = 3 + idx;
            const vals: (string | number)[] = [
              pt.fullLabel,
              pt.tripCount,
              pt.grossIncome,
              pt.totalExpenses,
              pt.pmsCost,
              pt.netProfit,
              summary.breakevenTarget,
            ];
            vals.forEach((v, c) => {
              setTr(r, c, v, {
                font: { name: "Calibri", sz: 10, bold: c === 5, color: { rgb: "1E293B" } },
                alignment: { horizontal: c >= 2 ? "right" : c === 1 ? "center" : "left" },
                border: thinBorder,
                ...(c >= 2 ? { numFmt: CURRENCY_FMT } : {}),
              });
            });
          });
          trWs["!ref"] = XLSX.utils.encode_range(
            { r: 0, c: 0 },
            { r: 2 + flatTruckTrend.length, c: trHeaders.length - 1 }
          );
          trWs["!cols"] = [
            { wch: 14 },
            { wch: 8 },
            { wch: 16 },
            { wch: 16 },
            { wch: 14 },
            { wch: 16 },
            { wch: 16 },
          ];
          XLSX.utils.book_append_sheet(wb, trWs, safeSheetName("Monthly Trends"));
        }

        XLSX.writeFile(wb, `truck-performance-${plateSlug}-${periodSlug}.xlsx`);

        notifications.update({
          id: toastId,
          loading: false,
          title: "Excel Exported",
          message: `Downloaded truck-performance-${plateSlug}-${periodSlug}.xlsx`,
          color: "teal",
          autoClose: 3500,
        });
      } catch (err) {
        console.error("exportTruckXlsx error:", err);
        notifications.update({
          id: toastId,
          loading: false,
          title: "Export Failed",
          message: "Could not generate truck Excel report.",
          color: "red",
          autoClose: 4000,
        });
      } finally {
        setExporting(false);
      }
    },
    []
  );

  /* ── PER-TRUCK PDF ── */
  const exportTruckPdf = useCallback(
    async (
      breakdown: TruckBreakdownData,
      periodLabel: string,
      periodSlug: string
    ) => {
      setExporting(true);
      const { summary, trips } = breakdown;
      const plateSlug = safeSlug(summary.plateNumber);

      const toastId = notifications.show({
        loading: true,
        title: "Exporting Truck PDF",
        message: `Generating PDF report for ${summary.plateNumber}...`,
        autoClose: false,
        withCloseButton: false,
      });

      try {
        const [{ default: jsPDF }, { default: autoTable }] = await Promise.all([
          import("jspdf"),
          import("jspdf-autotable"),
        ]);

        const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });

        // Header banner
        doc.setFillColor(30, 41, 59);
        doc.rect(0, 0, 297, 24, "F");
        doc.setTextColor(255, 255, 255);
        doc.setFont("helvetica", "bold");
        doc.setFontSize(13);
        doc.text(
          `${COMPANY_TITLE} - TRUCK PERFORMANCE: ${summary.plateNumber} (${summary.fleetType})`,
          14,
          11
        );
        doc.setFont("helvetica", "normal");
        doc.setFontSize(9);
        doc.text(
          `Period: ${periodLabel}  |  Trips: ${summary.tripCount}  |  Status: ${statusLabel(summary.status)}`,
          14,
          18
        );

        // Summary box
        doc.setFillColor(248, 250, 252);
        doc.setDrawColor(203, 213, 225);
        doc.roundedRect(14, 28, 269, 20, 2, 2, "FD");
        doc.setTextColor(30, 41, 59);
        doc.setFont("helvetica", "bold");
        doc.setFontSize(8.5);
        doc.text(`Gross Income: ${fmtPdfPhp(summary.grossIncome)}`, 18, 35.5);
        doc.text(`Trip Expenses: ${fmtPdfPhp(summary.tripExpensesTotal)}`, 86, 35.5);
        doc.text(`PMS Cost: ${fmtPdfPhp(summary.pmsCost)}`, 154, 35.5);
        doc.text(`Net Profit: ${fmtPdfPhp(summary.netProfit)}`, 214, 35.5);

        doc.setFont("helvetica", "normal");
        doc.text(
          `Break-Even Target: ${summary.breakevenTarget > 0 ? fmtPdfPhp(summary.breakevenTarget) : "Not Set"}`,
          18,
          43
        );
        doc.text(
          `Progress: ${summary.breakevenTarget > 0 ? `${summary.progressPct.toFixed(1)}%` : "-"}`,
          86,
          43
        );
        doc.text(
          `Variance: ${summary.breakevenTarget > 0 ? fmtPdfPhp(summary.variance) : "-"}`,
          154,
          43
        );
        doc.text(`Avg Net/Trip: ${fmtPdfPhp(summary.avgNetPerTrip)}`, 214, 43);

        // Trips table
        const body = trips.map((tr) => [
          tr.pickupDate,
          tr.clientName,
          tr.ruta,
          tr.bookingDRNo || "-",
          fmtPdfPhp(tr.grossIncome),
          fmtPdfPhp(tr.fuelAndRfid),
          fmtPdfPhp(tr.crewCost),
          fmtPdfPhp(tr.otherExpenses),
          fmtPdfPhp(tr.totalExpense),
          fmtPdfPhp(tr.netProfit),
        ]);

        autoTable(doc, {
          startY: 53,
          head: [
            [
              "Date",
              "Client",
              "Route",
              "Booking/DR #",
              "Income",
              "Fuel/RFID",
              "Crew",
              "Other Exp.",
              "Total Exp.",
              "Net Profit",
            ],
          ],
          body:
            body.length > 0
              ? body
              : [["-", "No trips recorded for this period", "-", "-", "-", "-", "-", "-", "-", "-"]],
          foot:
            body.length > 0
              ? [
                  [
                    `TOTAL (${trips.length})`,
                    "",
                    "",
                    "",
                    fmtPdfPhp(summary.grossIncome),
                    fmtPdfPhp(summary.fuelAndRfid),
                    fmtPdfPhp(summary.crewCost),
                    fmtPdfPhp(summary.otherExpenses),
                    fmtPdfPhp(summary.tripExpensesTotal),
                    fmtPdfPhp(summary.grossIncome - summary.tripExpensesTotal),
                  ],
                ]
              : undefined,
          theme: "grid",
          styles: { fontSize: 7.2, cellPadding: 1.8, textColor: [30, 41, 59] },
          headStyles: {
            fillColor: [30, 58, 138],
            textColor: [255, 255, 255],
            fontStyle: "bold",
          },
          footStyles: {
            fillColor: [239, 246, 255],
            textColor: [30, 58, 138],
            fontStyle: "bold",
          },
          alternateRowStyles: { fillColor: [248, 250, 252] },
          columnStyles: {
            4: { halign: "right" },
            5: { halign: "right" },
            6: { halign: "right" },
            7: { halign: "right" },
            8: { halign: "right" },
            9: { halign: "right", fontStyle: "bold" },
          },
          didParseCell: (data) => {
            if (data.section === "foot" || data.section === "head") {
              if (data.column.index >= 4 && data.column.index <= 9) {
                data.cell.styles.halign = "right";
              }
              return;
            }
            if (data.section !== "body") return;
            const tr = trips[data.row.index];
            if (!tr) return;
            if (data.column.index === 9) {
              data.cell.styles.textColor =
                tr.netProfit < 0 ? [185, 28, 28] : [21, 128, 61];
            }
          },
        });

        const finalY = (doc as unknown as JsPDFWithAutoTable).lastAutoTable?.finalY ?? 60;
        doc.setFont("helvetica", "italic");
        doc.setFontSize(7.5);
        doc.setTextColor(100, 116, 139);
        doc.text(
          "Note: Cash Advance payroll deductions are excluded from operating expenses to avoid double-counting crew rates.",
          14,
          Math.min(finalY + 7, 200)
        );

        doc.save(`truck-performance-${plateSlug}-${periodSlug}.pdf`);

        notifications.update({
          id: toastId,
          loading: false,
          title: "PDF Exported",
          message: `Downloaded truck-performance-${plateSlug}-${periodSlug}.pdf`,
          color: "teal",
          autoClose: 3500,
        });
      } catch (err) {
        console.error("exportTruckPdf error:", err);
        notifications.update({
          id: toastId,
          loading: false,
          title: "Export Failed",
          message: "Could not generate truck PDF report.",
          color: "red",
          autoClose: 4000,
        });
      } finally {
        setExporting(false);
      }
    },
    []
  );

  return {
    exporting,
    exportFleetXlsx,
    exportFleetPdf,
    exportTruckXlsx,
    exportTruckPdf,
  };
}
