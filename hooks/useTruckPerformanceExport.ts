"use client";

import { useCallback, useState } from "react";
import { notifications } from "@mantine/notifications";
import LOGO from "@/app/assets/logo.png";
import {
  getExpenseCategoryRows,
  round2,
  type ExpenseCategoryBreakdown,
  type FleetTotals,
  type TruckBreakdownData,
  type TruckMonthlySummary,
  type YearlyTrendGroup,
} from "@/lib/utils/truckPerformance";

const COMPANY_TITLE = "KRISDOMINGO TRUCKING SERVICES OPC";
const CURRENCY_FMT = '"₱"#,##0.00;("₱"#,##0.00);"₱"0.00';

let cachedLogoAsset: { dataUrl: string; bytes: Uint8Array } | null = null;

async function getLogoAsset(): Promise<{ dataUrl: string; bytes: Uint8Array } | null> {
  if (cachedLogoAsset) return cachedLogoAsset;
  if (typeof window === "undefined") return null;
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.crossOrigin = "anonymous";
      el.onload = () => resolve(el);
      el.onerror = reject;
      el.src = LOGO.src;
    });

    const size = 256;
    const workCanvas = document.createElement("canvas");
    workCanvas.width = size;
    workCanvas.height = size;
    const wCtx = workCanvas.getContext("2d");
    if (!wCtx) return null;
    wCtx.drawImage(img, 0, 0, size, size);

    const imgData = wCtx.getImageData(0, 0, size, size);
    const data = imgData.data;

    // Border BFS flood-fill removes only the outer white background (preserves white letters/highlights inside logo)
    const visited = new Uint8Array(size * size);
    const queue = new Int32Array(size * size);
    let head = 0;
    let tail = 0;

    const isOuterWhite = (idx: number) => {
      const p = idx * 4;
      const r = data[p];
      const g = data[p + 1];
      const b = data[p + 2];
      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      return min >= 232 && max - min <= 28;
    };

    const enqueue = (x: number, y: number) => {
      const idx = y * size + x;
      if (visited[idx] || !isOuterWhite(idx)) return;
      visited[idx] = 1;
      queue[tail++] = idx;
    };

    for (let x = 0; x < size; x++) {
      enqueue(x, 0);
      enqueue(x, size - 1);
    }
    for (let y = 0; y < size; y++) {
      enqueue(0, y);
      enqueue(size - 1, y);
    }

    while (head < tail) {
      const idx = queue[head++];
      data[idx * 4 + 3] = 0;
      const x = idx % size;
      const y = (idx - x) / size;
      if (x > 0) enqueue(x - 1, y);
      if (x < size - 1) enqueue(x + 1, y);
      if (y > 0) enqueue(x, y - 1);
      if (y < size - 1) enqueue(x, y + 1);
    }

    // Soften 1px anti-aliased white fringe along the cutout edge
    for (let y = 1; y < size - 1; y++) {
      for (let x = 1; x < size - 1; x++) {
        const idx = y * size + x;
        if (visited[idx]) continue;
        const touchesBg =
          visited[idx - 1] || visited[idx + 1] || visited[idx - size] || visited[idx + size];
        if (!touchesBg) continue;
        const p = idx * 4;
        const r = data[p];
        const g = data[p + 1];
        const b = data[p + 2];
        const avg = (r + g + b) / 3;
        const spread = Math.max(r, g, b) - Math.min(r, g, b);
        if (avg >= 205 && spread <= 35) {
          data[p + 3] = Math.round(((255 - avg) / 50) * 255);
        }
      }
    }

    wCtx.putImageData(imgData, 0, 0);

    // Tightly crop transparent margins so logo fills the banner/cell cleanly
    let minX = size;
    let minY = size;
    let maxX = 0;
    let maxY = 0;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        if (data[(y * size + x) * 4 + 3] > 20) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }

    const outCanvas = document.createElement("canvas");
    outCanvas.width = size;
    outCanvas.height = size;
    const oCtx = outCanvas.getContext("2d");
    if (!oCtx) return null;

    if (maxX > minX && maxY > minY) {
      const cw = maxX - minX + 1;
      const ch = maxY - minY + 1;
      const side = Math.max(cw, ch);
      const dx = Math.round(((side - cw) / 2) * (size / side));
      const dy = Math.round(((side - ch) / 2) * (size / side));
      const dw = Math.round(cw * (size / side));
      const dh = Math.round(ch * (size / side));
      oCtx.drawImage(workCanvas, minX, minY, cw, ch, dx, dy, dw, dh);
    } else {
      oCtx.drawImage(workCanvas, 0, 0);
    }

    const dataUrl = outCanvas.toDataURL("image/png");
    const base64 = dataUrl.split(",")[1] ?? "";
    const bin = atob(base64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    cachedLogoAsset = { dataUrl, bytes };
    return cachedLogoAsset;
  } catch {
    return null;
  }
}

async function saveWorkbookWithLogo(
  XLSX: typeof import("xlsx-js-style"),
  wb: import("xlsx-js-style").WorkBook,
  filename: string
) {
  const logo = await getLogoAsset();
  if (!logo) {
    XLSX.writeFile(wb, filename);
    return;
  }

  const rawBuf = XLSX.write(wb, { bookType: "xlsx", type: "array" }) as ArrayBuffer;
  const { default: JSZip } = await import("jszip");
  const zip = await JSZip.loadAsync(rawBuf);

  zip.file("xl/media/logo.png", logo.bytes);

  const drawingXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">` +
    `<xdr:oneCellAnchor>` +
    `<xdr:from><xdr:col>0</xdr:col><xdr:colOff>38100</xdr:colOff><xdr:row>0</xdr:row><xdr:rowOff>19050</xdr:rowOff></xdr:from>` +
    `<xdr:ext cx="457200" cy="457200"/>` +
    `<xdr:pic>` +
    `<xdr:nvPicPr><xdr:cNvPr id="2" name="CompanyLogo"/><xdr:cNvPicPr><a:picLocks noChangeAspect="1"/></xdr:cNvPicPr></xdr:nvPicPr>` +
    `<xdr:blipFill><a:blip r:embed="rId1"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill>` +
    `<xdr:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="457200" cy="457200"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr>` +
    `</xdr:pic>` +
    `<xdr:clientData/>` +
    `</xdr:oneCellAnchor>` +
    `</xdr:wsDr>`;

  const drawingRelsXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
    `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/logo.png"/>` +
    `</Relationships>`;

  const sheetRelsXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
    `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing" Target="../drawings/drawing1.xml"/>` +
    `</Relationships>`;

  zip.file("xl/drawings/drawing1.xml", drawingXml);
  zip.file("xl/drawings/_rels/drawing1.xml.rels", drawingRelsXml);
  zip.file("xl/worksheets/_rels/sheet1.xml.rels", sheetRelsXml);

  const ctFile = zip.file("[Content_Types].xml");
  if (ctFile) {
    let ct = await ctFile.async("string");
    if (!ct.includes("/xl/drawings/drawing1.xml")) {
      ct = ct.replace(
        "</Types>",
        `<Override PartName="/xl/drawings/drawing1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/></Types>`
      );
      zip.file("[Content_Types].xml", ct);
    }
  }

  const sheet1File = zip.file("xl/worksheets/sheet1.xml");
  if (sheet1File) {
    let sheet1 = await sheet1File.async("string");
    if (!sheet1.includes('xmlns:r=')) {
      sheet1 = sheet1.replace(
        "<worksheet ",
        '<worksheet xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" '
      );
    }
    const drawingTag = `<drawing r:id="rId1"/>`;
    if (sheet1.includes("<ignoredErrors>")) {
      sheet1 = sheet1.replace("<ignoredErrors>", `${drawingTag}<ignoredErrors>`);
    } else {
      sheet1 = sheet1.replace("</worksheet>", `${drawingTag}</worksheet>`);
    }
    zip.file("xl/worksheets/sheet1.xml", sheet1);
  }

  const outBlob = await zip.generateAsync({
    type: "blob",
    mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(outBlob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function fmtPdfPhp(val: number): string {
  const abs = Math.abs(val).toLocaleString("en-PH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return val < 0 ? `-PHP ${abs}` : `PHP ${abs}`;
}

function statusLabel(t: Pick<TruckMonthlySummary, "status" | "beyondPct" | "progressPct">): string {
  if (t.status === "hit") {
    return t.beyondPct > 0 ? `Hit (+${t.beyondPct.toFixed(1)}%)` : "Hit (100%)";
  }
  if (t.status === "short") {
    const shortPct = round2(Math.max(0, 100 - t.progressPct));
    return `Short (-${shortPct.toFixed(1)}%)`;
  }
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

function calcOtherAndFees(b: ExpenseCategoryBreakdown): number {
  return round2(b.cashOutFee + b.passway + b.gateAndParking + b.penalties + b.otherMisc + b.subconRate);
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

        // ── Sheet 1: Fleet Summary (with per-category expense columns before Total Expenses) ──
        const headers = [
          "Plate #",
          "Fleet",
          "Trips",
          "Gross Income",
          "Driver's Salary",
          "Helper's Salary",
          "Diesel / Fuel",
          "Toll & RFID",
          "Repairs & PMS",
          "Other Exp.",
          "Total Expenses",
          "Net Profit",
          "Break-Even Target",
          "Variance",
          "Progress",
          "Status",
        ];

        const currencyCols = new Set([3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]);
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

        setCell(0, 1, `${COMPANY_TITLE} — Truck Performance & Break-Even`, titleStyle);
        setCell(
          1,
          1,
          `Period: ${periodLabel} · Generated: ${new Date().toLocaleString("en-PH")}`,
          subStyle
        );

        // Expense category columns: 4..9 (Driver, Helper, Diesel, Toll/RFID, Repairs/PMS, Other), 10 = Total Expenses
        const isExpCategoryCol = (c: number) => c >= 4 && c <= 9;
        const isTotalExpCol = (c: number) => c === 10;

        const headerRow = 3;
        headers.forEach((h, c) =>
          setCell(
            headerRow,
            c,
            h,
            isTotalExpCol(c)
              ? { ...headerStyle, fill: { fgColor: { rgb: "991B1B" } } }
              : isExpCategoryCol(c)
                ? { ...headerStyle, fill: { fgColor: { rgb: "B91C1C" } } }
                : headerStyle
          )
        );

        trucks.forEach((t, idx) => {
          const r = headerRow + 1 + idx;
          const rowBg = idx % 2 === 1 ? "F8FAFC" : "FFFFFF";
          const b = t.expenseBreakdown;
          const tollRfid = round2(b.rfidLoad + b.tollFee);
          const repairsPms = round2(b.repairsMaintenance + b.pmsCost);
          const otherExp = calcOtherAndFees(b);

          const values: (string | number)[] = [
            t.plateNumber,
            t.fleetType,
            t.tripCount,
            t.grossIncome,
            b.driverSalary,
            b.helperSalary,
            b.diesel,
            tollRfid,
            repairsPms,
            otherExp,
            t.totalExpenses,
            t.netProfit,
            t.breakevenTarget,
            t.breakevenTarget > 0 ? t.variance : 0,
            t.breakevenTarget > 0 ? t.progressPct / 100 : 0,
            statusLabel(t),
          ];

          values.forEach((v, c) => {
            const isExpCat = isExpCategoryCol(c);
            const isTotExp = isTotalExpCol(c);
            const isNetNeg = c === 11 && t.netProfit < 0;
            const isStatusHit = c === 15 && t.status === "hit";
            const isStatusShort = c === 15 && t.status === "short";

            setCell(r, c, v, {
              font: {
                name: "Calibri",
                sz: 10,
                bold: c === 0 || isTotExp || c === 11 || c === 15,
                color: {
                  rgb:
                    isTotExp || isNetNeg || isStatusShort
                      ? "B91C1C"
                      : isExpCat
                        ? "991B1B"
                        : isStatusHit
                          ? "15803D"
                          : "1E293B",
                },
              },
              fill: {
                fgColor: {
                  rgb: isTotExp ? "FEE2E2" : isExpCat ? "FEF2F2" : rowBg,
                },
              },
              alignment: {
                horizontal:
                  currencyCols.has(c) || c === 14
                    ? "right"
                    : c === 2 || c === 15
                      ? "center"
                      : "left",
                vertical: "center",
              },
              border: thinBorder,
              ...(currencyCols.has(c) ? { numFmt: CURRENCY_FMT } : {}),
              ...(c === 14 ? { numFmt: "0.0%" } : {}),
            });
          });
        });

        const totalRowIdx = headerRow + 1 + trucks.length;
        const tb = totals.expenseBreakdown;
        const totalBreakeven = trucks.reduce((s, t) => s + t.breakevenTarget, 0);
        const totalValues: (string | number)[] = [
          `TOTAL (${totals.truckCount} Trucks)`,
          "",
          totals.totalTrips,
          totals.totalGrossIncome,
          tb.driverSalary,
          tb.helperSalary,
          tb.diesel,
          round2(tb.rfidLoad + tb.tollFee),
          round2(tb.repairsMaintenance + tb.pmsCost),
          calcOtherAndFees(tb),
          totals.totalExpenses,
          totals.totalNetProfit,
          totalBreakeven,
          totalBreakeven > 0 ? totals.totalNetProfit - totalBreakeven : 0,
          totalBreakeven > 0 ? Math.max(0, totals.totalNetProfit / totalBreakeven) : 0,
          `${totals.trucksHitBreakeven}/${totals.trucksWithTarget} Hit`,
        ];

        totalValues.forEach((v, c) => {
          const isExpCat = isExpCategoryCol(c);
          const isTotExp = isTotalExpCol(c);
          setCell(totalRowIdx, c, v, {
            font: {
              name: "Calibri",
              sz: 10,
              bold: true,
              color: {
                rgb: isTotExp ? "7F1D1D" : isExpCat ? "991B1B" : "1E3A8A",
              },
            },
            fill: {
              fgColor: {
                rgb: isTotExp ? "FECACA" : isExpCat ? "FEE2E2" : "EFF6FF",
              },
            },
            alignment: {
              horizontal:
                currencyCols.has(c) || c === 14
                  ? "right"
                  : c === 2 || c === 15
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
            ...(c === 14 ? { numFmt: "0.0%" } : {}),
          });
        });

        ws["!ref"] = XLSX.utils.encode_range(
          { r: 0, c: 0 },
          { r: totalRowIdx, c: headers.length - 1 }
        );
        ws["!merges"] = [
          { s: { r: 0, c: 1 }, e: { r: 0, c: headers.length - 1 } },
          { s: { r: 1, c: 1 }, e: { r: 1, c: headers.length - 1 } },
        ];
        ws["!rows"] = [{ hpt: 22 }, { hpt: 20 }];
        ws["!cols"] = [
          { wch: 15 },
          { wch: 10 },
          { wch: 8 },
          { wch: 15 },
          { wch: 15 },
          { wch: 15 },
          { wch: 15 },
          { wch: 14 },
          { wch: 15 },
          { wch: 14 },
          { wch: 16 },
          { wch: 16 },
          { wch: 17 },
          { wch: 15 },
          { wch: 10 },
          { wch: 15 },
        ];

        XLSX.utils.book_append_sheet(wb, ws, safeSheetName("Fleet Summary"));

        // ── Sheet 2: Expense Breakdown by Category (Itemized Summary) ──
        const catRows = getExpenseCategoryRows(totals.expenseBreakdown, true);
        const catWs: Record<string, unknown> = {};
        const setCatCell = (
          r: number,
          c: number,
          v: string | number,
          s?: Record<string, unknown>
        ) => {
          const ref = XLSX.utils.encode_cell({ r, c });
          catWs[ref] = { v, t: typeof v === "number" ? "n" : "s", ...(s ? { s } : {}) };
        };

        setCatCell(0, 0, `${COMPANY_TITLE} — Expense Summary by Category`, titleStyle);
        setCatCell(1, 0, `Period: ${periodLabel} · ${totals.truckCount} Trucks · ${totals.totalTrips} Trips`, subStyle);

        ["Expense Category", "Total Amount", "% of Total Expenses"].forEach((h, c) =>
          setCatCell(3, c, h, headerStyle)
        );

        catRows.forEach((row, idx) => {
          const r = 4 + idx;
          const pct = totals.totalExpenses > 0 ? row.amount / totals.totalExpenses : 0;
          const bg = idx % 2 === 1 ? "F8FAFC" : "FFFFFF";
          setCatCell(r, 0, row.label, {
            font: { name: "Calibri", sz: 10, color: { rgb: "1E293B" } },
            fill: { fgColor: { rgb: bg } },
            border: thinBorder,
          });
          setCatCell(r, 1, row.amount, {
            font: { name: "Calibri", sz: 10, bold: true, color: { rgb: "1E293B" } },
            fill: { fgColor: { rgb: bg } },
            alignment: { horizontal: "right" },
            border: thinBorder,
            numFmt: CURRENCY_FMT,
          });
          setCatCell(r, 2, pct, {
            font: { name: "Calibri", sz: 10, color: { rgb: "475569" } },
            fill: { fgColor: { rgb: bg } },
            alignment: { horizontal: "right" },
            border: thinBorder,
            numFmt: "0.0%",
          });
        });

        const catTotalRow = 4 + catRows.length;
        const catTotalBorder = {
          top: { style: "medium", color: { rgb: "991B1B" } },
          bottom: { style: "double", color: { rgb: "991B1B" } },
          left: thinBorder.left,
          right: thinBorder.right,
        };
        setCatCell(catTotalRow, 0, "TOTAL EXPENSES", {
          font: { name: "Calibri", sz: 10, bold: true, color: { rgb: "991B1B" } },
          fill: { fgColor: { rgb: "FEE2E2" } },
          border: catTotalBorder,
        });
        setCatCell(catTotalRow, 1, totals.totalExpenses, {
          font: { name: "Calibri", sz: 10, bold: true, color: { rgb: "991B1B" } },
          fill: { fgColor: { rgb: "FEE2E2" } },
          alignment: { horizontal: "right" },
          border: catTotalBorder,
          numFmt: CURRENCY_FMT,
        });
        setCatCell(catTotalRow, 2, totals.totalExpenses > 0 ? 1 : 0, {
          font: { name: "Calibri", sz: 10, bold: true, color: { rgb: "991B1B" } },
          fill: { fgColor: { rgb: "FEE2E2" } },
          alignment: { horizontal: "right" },
          border: catTotalBorder,
          numFmt: "0.0%",
        });

        catWs["!ref"] = XLSX.utils.encode_range({ r: 0, c: 0 }, { r: catTotalRow, c: 2 });
        catWs["!merges"] = [
          { s: { r: 0, c: 0 }, e: { r: 0, c: 2 } },
          { s: { r: 1, c: 0 }, e: { r: 1, c: 2 } },
        ];
        catWs["!cols"] = [{ wch: 30 }, { wch: 18 }, { wch: 20 }];
        XLSX.utils.book_append_sheet(wb, catWs, safeSheetName("Expense Breakdown"));

        // ── Sheet 3: Yearly Monthly Trends ──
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
          setTrendCell(
            0,
            0,
            `Fleet Monthly Trends (${yearlyTrends.map((g) => g.year).join(", ")})`,
            titleStyle
          );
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

        await saveWorkbookWithLogo(XLSX, wb, `truck-performance-fleet-${periodSlug}.xlsx`);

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
        const [{ default: jsPDF }, { default: autoTable }, logo] = await Promise.all([
          import("jspdf"),
          import("jspdf-autotable"),
          getLogoAsset(),
        ]);

        const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });

        // Header banner
        doc.setFillColor(30, 41, 59);
        doc.rect(0, 0, 297, 24, "F");
        if (logo) {
          doc.addImage(logo.dataUrl, "PNG", 14, 3, 18, 18);
        }
        const textX = logo ? 36 : 14;
        doc.setTextColor(255, 255, 255);
        doc.setFont("helvetica", "bold");
        doc.setFontSize(13);
        doc.text(`${COMPANY_TITLE} - TRUCK PERFORMANCE & BREAK-EVEN`, textX, 11);
        doc.setFont("helvetica", "normal");
        doc.setFontSize(9);
        doc.text(
          `Period: ${periodLabel}  |  Generated: ${new Date().toLocaleString("en-PH")}`,
          textX,
          18
        );

        // Summary strip
        doc.setFillColor(248, 250, 252);
        doc.setDrawColor(203, 213, 225);
        doc.roundedRect(14, 28, 269, 13, 2, 2, "FD");
        doc.setTextColor(30, 41, 59);
        doc.setFont("helvetica", "bold");
        doc.setFontSize(8.5);
        doc.text(`Gross Income: ${fmtPdfPhp(totals.totalGrossIncome)}`, 18, 36);
        doc.text(`Total Expenses: ${fmtPdfPhp(totals.totalExpenses)}`, 92, 36);
        doc.text(`Net Profit: ${fmtPdfPhp(totals.totalNetProfit)}`, 166, 36);
        doc.text(
          `Break-Even Hit: ${totals.trucksHitBreakeven} / ${totals.trucksWithTarget} Trucks`,
          232,
          36
        );

        // Main Fleet Table with per-category expense columns
        const body = trucks.map((t) => {
          const b = t.expenseBreakdown;
          return [
            t.plateNumber,
            String(t.tripCount),
            fmtPdfPhp(t.grossIncome),
            fmtPdfPhp(b.driverSalary),
            fmtPdfPhp(b.helperSalary),
            fmtPdfPhp(b.diesel),
            fmtPdfPhp(round2(b.rfidLoad + b.tollFee)),
            fmtPdfPhp(round2(b.repairsMaintenance + b.pmsCost)),
            fmtPdfPhp(calcOtherAndFees(b)),
            fmtPdfPhp(t.totalExpenses),
            fmtPdfPhp(t.netProfit),
            t.breakevenTarget > 0 ? fmtPdfPhp(t.breakevenTarget) : "Not Set",
            statusLabel(t),
          ];
        });

        const tb = totals.expenseBreakdown;
        const totalBreakeven = trucks.reduce((s, t) => s + t.breakevenTarget, 0);

        autoTable(doc, {
          startY: 45,
          head: [
            [
              "Plate #",
              "Trips",
              "Gross Income",
              "Driver",
              "Helper",
              "Diesel",
              "Toll/RFID",
              "Repairs/PMS",
              "Other Exp.",
              "Total Exp.",
              "Net Profit",
              "Break-Even",
              "Status",
            ],
          ],
          body,
          foot: [
            [
              `TOTAL (${totals.truckCount})`,
              String(totals.totalTrips),
              fmtPdfPhp(totals.totalGrossIncome),
              fmtPdfPhp(tb.driverSalary),
              fmtPdfPhp(tb.helperSalary),
              fmtPdfPhp(tb.diesel),
              fmtPdfPhp(round2(tb.rfidLoad + tb.tollFee)),
              fmtPdfPhp(round2(tb.repairsMaintenance + tb.pmsCost)),
              fmtPdfPhp(calcOtherAndFees(tb)),
              fmtPdfPhp(totals.totalExpenses),
              fmtPdfPhp(totals.totalNetProfit),
              totalBreakeven > 0 ? fmtPdfPhp(totalBreakeven) : "-",
              `${totals.trucksHitBreakeven}/${totals.trucksWithTarget} Hit`,
            ],
          ],
          theme: "grid",
          styles: { fontSize: 6.5, cellPadding: 1.5, textColor: [30, 41, 59] },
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
            1: { halign: "center" },
            2: { halign: "right" },
            3: { halign: "right" },
            4: { halign: "right" },
            5: { halign: "right" },
            6: { halign: "right" },
            7: { halign: "right" },
            8: { halign: "right" },
            9: { halign: "right", fontStyle: "bold" },
            10: { halign: "right", fontStyle: "bold" },
            11: { halign: "right" },
            12: { halign: "center", fontStyle: "bold" },
          },
          didParseCell: (data) => {
            const c = data.column.index;
            const isExpCat = c >= 3 && c <= 8;
            const isTotExp = c === 9;
            if (data.section === "head") {
              if (c === 1 || c === 12) {
                data.cell.styles.halign = "center";
              } else if (c >= 2 && c <= 11) {
                data.cell.styles.halign = "right";
              }
              if (isTotExp) data.cell.styles.fillColor = [153, 27, 27];
              else if (isExpCat) data.cell.styles.fillColor = [185, 28, 28];
              return;
            }
            if (data.section === "foot") {
              if (c === 1 || c === 12) {
                data.cell.styles.halign = "center";
              } else if (c >= 2 && c <= 11) {
                data.cell.styles.halign = "right";
              }
              if (isTotExp) {
                data.cell.styles.fillColor = [254, 202, 202];
                data.cell.styles.textColor = [127, 29, 29];
              } else if (isExpCat) {
                data.cell.styles.fillColor = [254, 226, 226];
                data.cell.styles.textColor = [153, 27, 27];
              }
              return;
            }
            if (data.section !== "body") return;
            const row = trucks[data.row.index];
            if (!row) return;
            if (isTotExp) {
              data.cell.styles.fillColor = [254, 226, 226];
              data.cell.styles.textColor = [185, 28, 28];
            } else if (isExpCat) {
              data.cell.styles.fillColor = [254, 242, 242];
              data.cell.styles.textColor = [153, 27, 27];
            }
            if (c === 10) {
              data.cell.styles.textColor =
                row.netProfit < 0 ? [185, 28, 28] : [21, 128, 61];
            }
            if (c === 12) {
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

        // ── Sheet 1: Summary (with itemized expense categories) ──
        const sumWs: Record<string, unknown> = {};
        const setSum = (r: number, c: number, v: string | number, s?: Record<string, unknown>) => {
          const ref = XLSX.utils.encode_cell({ r, c });
          sumWs[ref] = { v, t: typeof v === "number" ? "n" : "s", ...(s ? { s } : {}) };
        };

        setSum(0, 1, `${COMPANY_TITLE} — Truck Performance Summary`, titleStyle);
        setSum(1, 1, `Plate #: ${summary.plateNumber} (${summary.fleetType}) · Period: ${periodLabel}`);

        const catRows = getExpenseCategoryRows(summary.expenseBreakdown, !summary.isSubcon);
        const summaryRows: [string, string | number, boolean, boolean][] = [
          ["Trips Completed", summary.tripCount, false, false],
          ["Gross Income", summary.grossIncome, true, true],
          ...catRows.map(
            (cat): [string, string | number, boolean, boolean] => [
              `Expense — ${cat.label}`,
              cat.amount,
              true,
              false,
            ]
          ),
          ["Total Expenses", summary.totalExpenses, true, true],
          ["Net Operating Profit", summary.netProfit, true, true],
          ["Monthly Break-Even Target", summary.breakevenTarget, true, false],
          ["Variance vs Break-Even", summary.breakevenTarget > 0 ? summary.variance : 0, true, false],
          ["Break-Even Status", statusLabel(summary), false, true],
        ];

        setSum(3, 0, "Metric / Category", headerStyle);
        setSum(3, 1, "Value", headerStyle);
        summaryRows.forEach(([label, val, isCurr, bold], idx) => {
          const r = 4 + idx;
          const isExpTotal = label === "Total Expenses";
          const isNetRow = label === "Net Operating Profit";
          const textRgb = isExpTotal ? "991B1B" : isNetRow ? "1E3A8A" : "1E293B";
          const fillObj = isExpTotal
            ? { fgColor: { rgb: "FEE2E2" } }
            : isNetRow
              ? { fgColor: { rgb: "EFF6FF" } }
              : undefined;
          setSum(r, 0, label, {
            font: { name: "Calibri", sz: 10, bold, color: { rgb: textRgb } },
            ...(fillObj ? { fill: fillObj } : {}),
            border: thinBorder,
          });
          setSum(r, 1, val, {
            font: { name: "Calibri", sz: 10, bold, color: { rgb: textRgb } },
            ...(fillObj ? { fill: fillObj } : {}),
            alignment: { horizontal: typeof val === "number" ? "right" : "center" },
            border: thinBorder,
            ...(isCurr ? { numFmt: CURRENCY_FMT } : {}),
          });
        });

        sumWs["!ref"] = XLSX.utils.encode_range({ r: 0, c: 0 }, { r: 3 + summaryRows.length, c: 1 });
        sumWs["!rows"] = [{ hpt: 22 }, { hpt: 20 }];
        sumWs["!cols"] = [{ wch: 38 }, { wch: 24 }];
        XLSX.utils.book_append_sheet(wb, sumWs, safeSheetName("Summary"));

        // ── Sheet 2: Trip Breakdown (split Driver, Helper, Diesel, Toll/RFID, Other Exp.) ──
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
          "Driver's Salary",
          "Helper's Salary",
          "Diesel / Fuel",
          "Toll & RFID",
          "Other Exp.",
          "Total Expense",
          "Net Profit",
        ];
        // Expense category columns in Trip Breakdown: 5..9, 10 = Total Expense
        const isTripExpCat = (c: number) => c >= 5 && c <= 9;
        const isTripTotExp = (c: number) => c === 10;

        setTrip(0, 0, `${summary.plateNumber} — Per-Trip Breakdown (${periodLabel})`, titleStyle);
        tripHeaders.forEach((h, c) =>
          setTrip(
            2,
            c,
            h,
            isTripTotExp(c)
              ? { ...headerStyle, fill: { fgColor: { rgb: "991B1B" } } }
              : isTripExpCat(c)
                ? { ...headerStyle, fill: { fgColor: { rgb: "B91C1C" } } }
                : headerStyle
          )
        );

        trips.forEach((tr, idx) => {
          const r = 3 + idx;
          const tollRfid = round2(tr.rfidLoad + tr.tollFee);
          const otherTrip = round2(
            tr.totalExpense - tr.driverSalary - tr.helperSalary - tr.diesel - tollRfid
          );
          const vals: (string | number)[] = [
            tr.pickupDate,
            tr.clientName,
            tr.ruta,
            tr.bookingDRNo || "—",
            tr.grossIncome,
            tr.driverSalary,
            tr.helperSalary,
            tr.diesel,
            tollRfid,
            otherTrip,
            tr.totalExpense,
            tr.netProfit,
          ];
          vals.forEach((v, c) => {
            const isExpCat = isTripExpCat(c);
            const isTotExp = isTripTotExp(c);
            setTrip(r, c, v, {
              font: {
                name: "Calibri",
                sz: 10,
                bold: isTotExp || c === 11,
                color: {
                  rgb:
                    isTotExp || (c === 11 && tr.netProfit < 0)
                      ? "B91C1C"
                      : isExpCat
                        ? "991B1B"
                        : "1E293B",
                },
              },
              ...(isTotExp
                ? { fill: { fgColor: { rgb: "FEE2E2" } } }
                : isExpCat
                  ? { fill: { fgColor: { rgb: "FEF2F2" } } }
                  : {}),
              alignment: { horizontal: c >= 4 ? "right" : "left" },
              border: thinBorder,
              ...(c >= 4 ? { numFmt: CURRENCY_FMT } : {}),
            });
          });
        });

        const sb = summary.expenseBreakdown;
        const totalTollRfid = round2(sb.rfidLoad + sb.tollFee);
        const totalOtherTrip = round2(
          summary.tripExpensesTotal - sb.driverSalary - sb.helperSalary - sb.diesel - totalTollRfid
        );
        const totalTripRow = 3 + trips.length;
        const tripTotalVals: (string | number)[] = [
          `TOTAL (${trips.length} Trips)`,
          "",
          "",
          "",
          summary.grossIncome,
          sb.driverSalary,
          sb.helperSalary,
          sb.diesel,
          totalTollRfid,
          totalOtherTrip,
          summary.tripExpensesTotal,
          round2(summary.grossIncome - summary.tripExpensesTotal),
        ];
        tripTotalVals.forEach((v, c) => {
          const isExpCat = isTripExpCat(c);
          const isTotExp = isTripTotExp(c);
          setTrip(totalTripRow, c, v, {
            font: {
              name: "Calibri",
              sz: 10,
              bold: true,
              color: {
                rgb: isTotExp ? "7F1D1D" : isExpCat ? "991B1B" : "1E3A8A",
              },
            },
            fill: {
              fgColor: {
                rgb: isTotExp ? "FECACA" : isExpCat ? "FEE2E2" : "EFF6FF",
              },
            },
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
          { wch: 15 },
          { wch: 15 },
          { wch: 14 },
          { wch: 14 },
          { wch: 14 },
          { wch: 15 },
          { wch: 15 },
        ];
        XLSX.utils.book_append_sheet(wb, tripWs, safeSheetName("Trip Breakdown"));

        // ── Sheet 3: Yearly Monthly Trends ──
        const flatTruckTrend = yearlyTrends.flatMap((g) =>
          g.months.map((m) => ({ ...m, fullLabel: `${m.label} ${g.year}` }))
        );
        if (flatTruckTrend.length > 0) {
          const trWs: Record<string, unknown> = {};
          const setTr = (r: number, c: number, v: string | number, s?: Record<string, unknown>) => {
            const ref = XLSX.utils.encode_cell({ r, c });
            trWs[ref] = { v, t: typeof v === "number" ? "n" : "s", ...(s ? { s } : {}) };
          };
          const trHeaders = [
            "Month",
            "Trips",
            "Gross Income",
            "Total Expenses",
            "PMS Cost",
            "Net Profit",
            "Break-Even",
          ];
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

        await saveWorkbookWithLogo(XLSX, wb, `truck-performance-${plateSlug}-${periodSlug}.xlsx`);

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
        const [{ default: jsPDF }, { default: autoTable }, logo] = await Promise.all([
          import("jspdf"),
          import("jspdf-autotable"),
          getLogoAsset(),
        ]);

        const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });

        // Header banner
        doc.setFillColor(30, 41, 59);
        doc.rect(0, 0, 297, 24, "F");
        if (logo) {
          doc.addImage(logo.dataUrl, "PNG", 14, 3, 18, 18);
        }
        const textX = logo ? 36 : 14;
        doc.setTextColor(255, 255, 255);
        doc.setFont("helvetica", "bold");
        doc.setFontSize(13);
        doc.text(
          `${COMPANY_TITLE} - TRUCK PERFORMANCE: ${summary.plateNumber} (${summary.fleetType})`,
          textX,
          11
        );
        doc.setFont("helvetica", "normal");
        doc.setFontSize(9);
        doc.text(
          `Period: ${periodLabel}  |  Trips: ${summary.tripCount}  |  Status: ${statusLabel(summary)}`,
          textX,
          18
        );

        // Summary box
        doc.setFillColor(248, 250, 252);
        doc.setDrawColor(203, 213, 225);
        doc.roundedRect(14, 28, 269, 18, 2, 2, "FD");
        doc.setTextColor(30, 41, 59);
        doc.setFont("helvetica", "bold");
        doc.setFontSize(8.5);
        doc.text(`Gross Income: ${fmtPdfPhp(summary.grossIncome)}`, 18, 35);
        doc.text(`Total Expenses: ${fmtPdfPhp(summary.totalExpenses)}`, 86, 35);
        doc.text(`PMS Cost: ${fmtPdfPhp(summary.pmsCost)}`, 154, 35);
        doc.text(`Net Profit: ${fmtPdfPhp(summary.netProfit)}`, 214, 35);

        doc.setFont("helvetica", "normal");
        doc.text(
          `Break-Even Target: ${summary.breakevenTarget > 0 ? fmtPdfPhp(summary.breakevenTarget) : "Not Set"}`,
          18,
          42
        );
        doc.text(
          `Progress: ${summary.breakevenTarget > 0 ? `${summary.progressPct.toFixed(1)}%` : "-"}`,
          86,
          42
        );
        doc.text(
          `Variance: ${summary.breakevenTarget > 0 ? fmtPdfPhp(summary.variance) : "-"}`,
          154,
          42
        );
        doc.text(`Avg Net/Trip: ${fmtPdfPhp(summary.avgNetPerTrip)}`, 214, 42);

        // Per-Trip Breakdown
        const sb = summary.expenseBreakdown;
        const totalTollRfid = round2(sb.rfidLoad + sb.tollFee);
        const totalOtherTrip = round2(
          summary.tripExpensesTotal - sb.driverSalary - sb.helperSalary - sb.diesel - totalTollRfid
        );

        const body = trips.map((tr) => {
          const tollRfid = round2(tr.rfidLoad + tr.tollFee);
          const otherTrip = round2(
            tr.totalExpense - tr.driverSalary - tr.helperSalary - tr.diesel - tollRfid
          );
          return [
            tr.pickupDate,
            tr.clientName,
            tr.ruta,
            tr.bookingDRNo || "-",
            fmtPdfPhp(tr.grossIncome),
            fmtPdfPhp(tr.driverSalary),
            fmtPdfPhp(tr.helperSalary),
            fmtPdfPhp(tr.diesel),
            fmtPdfPhp(tollRfid),
            fmtPdfPhp(otherTrip),
            fmtPdfPhp(tr.totalExpense),
            fmtPdfPhp(tr.netProfit),
          ];
        });

        autoTable(doc, {
          startY: 50,
          head: [
            [
              "Date",
              "Client",
              "Route",
              "DR #",
              "Income",
              "Driver",
              "Helper",
              "Diesel",
              "Toll/RFID",
              "Other",
              "Total Exp.",
              "Net Profit",
            ],
          ],
          body:
            body.length > 0
              ? body
              : [["-", "No trips recorded for this period", "-", "-", "-", "-", "-", "-", "-", "-", "-", "-"]],
          foot:
            body.length > 0
              ? [
                  [
                    `TOTAL (${trips.length})`,
                    "",
                    "",
                    "",
                    fmtPdfPhp(summary.grossIncome),
                    fmtPdfPhp(sb.driverSalary),
                    fmtPdfPhp(sb.helperSalary),
                    fmtPdfPhp(sb.diesel),
                    fmtPdfPhp(totalTollRfid),
                    fmtPdfPhp(totalOtherTrip),
                    fmtPdfPhp(summary.tripExpensesTotal),
                    fmtPdfPhp(round2(summary.grossIncome - summary.tripExpensesTotal)),
                  ],
                ]
              : undefined,
          theme: "grid",
          styles: { fontSize: 6.4, cellPadding: 1.4, textColor: [30, 41, 59] },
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
            9: { halign: "right" },
            10: { halign: "right", fontStyle: "bold" },
            11: { halign: "right", fontStyle: "bold" },
          },
          didParseCell: (data) => {
            const c = data.column.index;
            const isExpCat = c >= 5 && c <= 9;
            const isTotExp = c === 10;
            if (data.section === "head") {
              if (c >= 4 && c <= 11) {
                data.cell.styles.halign = "right";
              }
              if (isTotExp) data.cell.styles.fillColor = [153, 27, 27];
              else if (isExpCat) data.cell.styles.fillColor = [185, 28, 28];
              return;
            }
            if (data.section === "foot") {
              if (c >= 4 && c <= 11) {
                data.cell.styles.halign = "right";
              }
              if (isTotExp) {
                data.cell.styles.fillColor = [254, 202, 202];
                data.cell.styles.textColor = [127, 29, 29];
              } else if (isExpCat) {
                data.cell.styles.fillColor = [254, 226, 226];
                data.cell.styles.textColor = [153, 27, 27];
              }
              return;
            }
            if (data.section !== "body") return;
            const tr = trips[data.row.index];
            if (!tr) return;
            if (isTotExp) {
              data.cell.styles.fillColor = [254, 226, 226];
              data.cell.styles.textColor = [185, 28, 28];
            } else if (isExpCat) {
              data.cell.styles.fillColor = [254, 242, 242];
              data.cell.styles.textColor = [153, 27, 27];
            }
            if (c === 11) {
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
