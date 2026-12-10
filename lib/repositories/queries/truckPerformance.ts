import { db } from "@/lib/db";
import { booking, pmsLogs, tripExpenses, trucks } from "@/lib/db/schema";
import { and, desc, eq, gte, lte, sql } from "drizzle-orm";
import {
  calculateBreakEvenMetrics,
  calculateTripPerformance,
  classifyTripExpenseBucket,
  emptyExpenseBreakdown,
  round2,
  sumExpenseBreakdown,
  summarizeFleet,
  summarizeTruckMonth,
  toNum,
  type ExpenseCategoryBreakdown,
  type FleetTotals,
  type RawTripExpenseItem,
  type RawTripFinancial,
  type TruckBreakdownData,
  type TruckMonthlySummary,
  type TruckPmsLogItem,
  type TruckTrendPoint,
  type YearlyTrendGroup,
} from "@/lib/utils/truckPerformance";

const MONTH_NAMES_SHORT = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

const EXCLUDE_CANCELED_OR_FOUL = sql`coalesce(${booking.deliveryStatus}, '') !~* '(cancel|foul)'`;

// Mirrors lib/utils/excessDrop.ts for SQL-side aggregation
const CLIENT_EXCESS_DROP_SQL = sql`
  CASE
    WHEN ${booking.excessDropRate} IS NOT NULL AND TRIM(${booking.excessDropRate}::text) <> ''
      THEN GREATEST(0, ${booking.excessDropRate}::numeric)
    WHEN COALESCE(${booking.numberOfDrops}, 0) > 3
      THEN (${booking.numberOfDrops} - 3) * 300
    ELSE 0
  END
`;

const SUBCON_EXCESS_DROP_SQL = sql`
  CASE
    WHEN COALESCE(${booking.numberOfDrops}, 0) > 3
      THEN (${booking.numberOfDrops} - 3) * 200
    ELSE 0
  END
`;

// Mirrors isCashAdvanceExpense() in lib/utils/truckPerformance.ts
const IS_CASH_ADVANCE_SQL = sql`(
  LOWER(TRIM(${tripExpenses.expenseType})) = 'cash_advance'
  OR LOWER(TRIM(${tripExpenses.expenseType})) LIKE 'cash advance%'
)`;

export function getMonthBounds(year: number, month: number): {
  monthKey: string;
  label: string;
  start: string;
  end: string;
} {
  const mm = String(month).padStart(2, "0");
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return {
    monthKey: `${year}-${mm}`,
    label: `${MONTH_NAMES_SHORT[month - 1]} ${year}`,
    start: `${year}-${mm}-01`,
    end: `${year}-${mm}-${String(lastDay).padStart(2, "0")}`,
  };
}

/**
 * SQL-aggregated fleet performance for a given month.
 * Executes 4 small GROUP BY queries in a single parallel round-trip (zero 1:N fan-out,
 * zero large IN (...) UUID lists).
 */
export async function getFleetTruckPerformance(
  year: number,
  month: number,
  includeSubcon = false
): Promise<{ trucks: TruckMonthlySummary[]; totals: FleetTotals }> {
  const { start, end } = getMonthBounds(year, month);

  const truckFilter = includeSubcon
    ? eq(trucks.isActive, true)
    : and(eq(trucks.isActive, true), eq(trucks.isSubcon, false));

  const [truckRows, bookingAggRows, expenseAggRows, pmsAggRows] = await Promise.all([
    db
      .select({
        plateNumber: trucks.plateNumber,
        fleetType: trucks.fleetType,
        unitType: trucks.unitType,
        isSubcon: trucks.isSubcon,
        monthlyBreakeven: trucks.monthlyBreakeven,
      })
      .from(trucks)
      .where(truckFilter),

    db
      .select({
        plateNumber: booking.plateNumber,
        tripCount: sql<number>`COUNT(*)::int`,
        grossIncome: sql<string>`COALESCE(SUM(COALESCE(${booking.clientRate}::numeric, 0) + ${CLIENT_EXCESS_DROP_SQL}), 0)`,
        diesel: sql<string>`COALESCE(SUM(COALESCE(${booking.fuel}::numeric, 0)), 0)`,
        rfidLoad: sql<string>`COALESCE(SUM(COALESCE(${booking.rfidLoad}::numeric, 0)), 0)`,
        driverSalary: sql<string>`COALESCE(SUM(COALESCE(${booking.driverRate}::numeric, 0)), 0)`,
        helperSalary: sql<string>`COALESCE(SUM(COALESCE(${booking.helperRate}::numeric, 0)), 0)`,
        subconCost: sql<string>`COALESCE(SUM(COALESCE(${booking.truckerRate}::numeric, 0) + ${SUBCON_EXCESS_DROP_SQL}), 0)`,
      })
      .from(booking)
      .where(
        and(
          gte(booking.pickupDate, start),
          lte(booking.pickupDate, end),
          EXCLUDE_CANCELED_OR_FOUL
        )
      )
      .groupBy(booking.plateNumber),

    db
      .select({
        plateNumber: booking.plateNumber,
        expenseType: tripExpenses.expenseType,
        total: sql<string>`COALESCE(SUM(COALESCE(${tripExpenses.amount}::numeric, 0)), 0)`,
      })
      .from(tripExpenses)
      .innerJoin(booking, eq(tripExpenses.bookingId, booking.id))
      .where(
        and(
          gte(booking.pickupDate, start),
          lte(booking.pickupDate, end),
          EXCLUDE_CANCELED_OR_FOUL
        )
      )
      .groupBy(booking.plateNumber, tripExpenses.expenseType),

    db
      .select({
        plateNumber: pmsLogs.plateNumber,
        pmsCost: sql<string>`COALESCE(SUM(COALESCE(${pmsLogs.cost}::numeric, 0)), 0)`,
        pmsCount: sql<number>`COUNT(*)::int`,
      })
      .from(pmsLogs)
      .where(and(gte(pmsLogs.pmsDate, start), lte(pmsLogs.pmsDate, end)))
      .groupBy(pmsLogs.plateNumber),
  ]);

  const bookingMap = new Map(bookingAggRows.map((r) => [r.plateNumber, r]));
  const pmsMap = new Map(pmsAggRows.map((r) => [r.plateNumber, r]));

  const expenseByPlate = new Map<
    string,
    { breakdown: ExpenseCategoryBreakdown; otherTotal: number; cashAdvances: number }
  >();
  for (const row of expenseAggRows) {
    let entry = expenseByPlate.get(row.plateNumber);
    if (!entry) {
      entry = { breakdown: emptyExpenseBreakdown(), otherTotal: 0, cashAdvances: 0 };
      expenseByPlate.set(row.plateNumber, entry);
    }
    const amt = toNum(row.total);
    const bucket = classifyTripExpenseBucket(row.expenseType);
    if (bucket === null) {
      entry.cashAdvances += amt;
    } else {
      entry.breakdown[bucket] = round2(entry.breakdown[bucket] + amt);
      entry.otherTotal += amt;
    }
  }

  const summaries: TruckMonthlySummary[] = truckRows
    .map((t) => {
      const b = bookingMap.get(t.plateNumber);
      const e = expenseByPlate.get(t.plateNumber);
      const p = pmsMap.get(t.plateNumber);

      const tripCount = b?.tripCount ?? 0;
      const grossIncome = round2(toNum(b?.grossIncome));
      const pmsCost = round2(toNum(p?.pmsCost));
      const pmsCount = p?.pmsCount ?? 0;
      const breakdown = t.isSubcon
        ? emptyExpenseBreakdown()
        : e
          ? { ...e.breakdown }
          : emptyExpenseBreakdown();

      if (t.isSubcon) {
        breakdown.subconRate = round2(toNum(b?.subconCost));
      } else {
        breakdown.driverSalary = round2(toNum(b?.driverSalary));
        breakdown.helperSalary = round2(toNum(b?.helperSalary));
        breakdown.diesel = round2(toNum(b?.diesel));
        breakdown.rfidLoad = round2(breakdown.rfidLoad + toNum(b?.rfidLoad));
      }
      breakdown.pmsCost = pmsCost;

      const fuelAndRfid = t.isSubcon ? 0 : round2(toNum(b?.diesel) + toNum(b?.rfidLoad));
      const crewCost = t.isSubcon ? 0 : round2(breakdown.driverSalary + breakdown.helperSalary);
      const otherExpenses = t.isSubcon ? 0 : round2(e?.otherTotal ?? 0);
      const cashAdvancesExcluded = t.isSubcon ? 0 : round2(e?.cashAdvances ?? 0);
      const subconCost = t.isSubcon ? breakdown.subconRate : 0;
      const totalExpenses = sumExpenseBreakdown(breakdown);
      const tripExpensesTotal = round2(totalExpenses - pmsCost);
      const netProfit = round2(grossIncome - totalExpenses);
      const breakEven = calculateBreakEvenMetrics(netProfit, t.monthlyBreakeven, tripCount);

      return {
        plateNumber: t.plateNumber,
        fleetType: t.fleetType || t.unitType || "—",
        isSubcon: t.isSubcon,
        tripCount,
        grossIncome,
        fuelAndRfid,
        crewCost,
        otherExpenses,
        cashAdvancesExcluded,
        subconCost,
        tripExpensesTotal,
        pmsCost,
        pmsCount,
        expenseBreakdown: breakdown,
        totalExpenses,
        netProfit,
        ...breakEven,
      };
    })
    .sort((a, b) => {
      if (b.netProfit !== a.netProfit) return b.netProfit - a.netProfit;
      return a.plateNumber.localeCompare(b.plateNumber);
    });

  return {
    trucks: summaries,
    totals: summarizeFleet(summaries),
  };
}

/**
 * SQL-aggregated yearly trends (Jan–Dec per calendar year), sorted newest year FIRST
 * so when a new year arrives, the newest year's graph renders on top and previous years below.
 * Note: `deleteExpiredBookingsAction` (lib/actions/pod-cleanup.ts) purges bookings >60 days old,
 * so older months reflect whatever raw booking records remain in the database.
 */
export async function getTruckYearlyTrends(
  plateNumber: string | "ALL",
  selectedYear: number,
  includeSubcon = false
): Promise<YearlyTrendGroup[]> {
  const truckCondition =
    plateNumber !== "ALL"
      ? eq(trucks.plateNumber, plateNumber)
      : includeSubcon
        ? eq(trucks.isActive, true)
        : and(eq(trucks.isActive, true), eq(trucks.isSubcon, false));

  const bookingMonthExpr = sql<string>`LEFT(${booking.pickupDate}::text, 7)`;
  const pmsMonthExpr = sql<string>`LEFT(${pmsLogs.pmsDate}::text, 7)`;

  const [breakevenRow, bookingMonthRows, expenseMonthRows, pmsMonthRows] = await Promise.all([
    db
      .select({
        totalBreakeven: sql<string>`COALESCE(SUM(GREATEST(0, COALESCE(${trucks.monthlyBreakeven}::numeric, 0))), 0)`,
      })
      .from(trucks)
      .where(truckCondition)
      .then((rows) => rows[0]),

    db
      .select({
        monthKey: bookingMonthExpr,
        tripCount: sql<number>`COUNT(*)::int`,
        grossIncome: sql<string>`COALESCE(SUM(COALESCE(${booking.clientRate}::numeric, 0) + ${CLIENT_EXCESS_DROP_SQL}), 0)`,
        directExpenses: sql<string>`COALESCE(SUM(
          CASE
            WHEN ${trucks.isSubcon} = true
              THEN COALESCE(${booking.truckerRate}::numeric, 0) + ${SUBCON_EXCESS_DROP_SQL}
            ELSE COALESCE(${booking.fuel}::numeric, 0)
              + COALESCE(${booking.rfidLoad}::numeric, 0)
              + COALESCE(${booking.driverRate}::numeric, 0)
              + COALESCE(${booking.helperRate}::numeric, 0)
          END
        ), 0)`,
      })
      .from(booking)
      .innerJoin(trucks, eq(booking.plateNumber, trucks.plateNumber))
      .where(and(truckCondition, EXCLUDE_CANCELED_OR_FOUL))
      .groupBy(bookingMonthExpr),

    db
      .select({
        monthKey: bookingMonthExpr,
        otherExpenses: sql<string>`COALESCE(SUM(
          CASE
            WHEN ${trucks.isSubcon} = false AND NOT ${IS_CASH_ADVANCE_SQL}
              THEN COALESCE(${tripExpenses.amount}::numeric, 0)
            ELSE 0
          END
        ), 0)`,
      })
      .from(tripExpenses)
      .innerJoin(booking, eq(tripExpenses.bookingId, booking.id))
      .innerJoin(trucks, eq(booking.plateNumber, trucks.plateNumber))
      .where(and(truckCondition, EXCLUDE_CANCELED_OR_FOUL))
      .groupBy(bookingMonthExpr),

    db
      .select({
        monthKey: pmsMonthExpr,
        pmsCost: sql<string>`COALESCE(SUM(COALESCE(${pmsLogs.cost}::numeric, 0)), 0)`,
      })
      .from(pmsLogs)
      .innerJoin(trucks, eq(pmsLogs.plateNumber, trucks.plateNumber))
      .where(truckCondition)
      .groupBy(pmsMonthExpr),
  ]);

  const totalBreakeven = round2(toNum(breakevenRow?.totalBreakeven));

  const bookingByMonth = new Map(bookingMonthRows.map((r) => [r.monthKey, r]));
  const expenseByMonth = new Map(expenseMonthRows.map((r) => [r.monthKey, r]));
  const pmsByMonth = new Map(pmsMonthRows.map((r) => [r.monthKey, r]));

  const yearSet = new Set<number>([selectedYear]);
  for (const key of [...bookingByMonth.keys(), ...pmsByMonth.keys()]) {
    const y = Number(key.slice(0, 4));
    if (Number.isInteger(y) && y >= 2020 && y <= 2100) {
      yearSet.add(y);
    }
  }

  // Newest year first (top graph), previous year(s) below
  const sortedYears = Array.from(yearSet).sort((a, b) => b - a);

  return sortedYears.map((yr) => {
    const months: TruckTrendPoint[] = MONTH_NAMES_SHORT.map((shortName, idx) => {
      const mm = String(idx + 1).padStart(2, "0");
      const monthKey = `${yr}-${mm}`;
      const b = bookingByMonth.get(monthKey);
      const e = expenseByMonth.get(monthKey);
      const p = pmsByMonth.get(monthKey);

      const grossIncome = round2(toNum(b?.grossIncome));
      const directExp = round2(toNum(b?.directExpenses));
      const otherExp = round2(toNum(e?.otherExpenses));
      const pmsCost = round2(toNum(p?.pmsCost));
      const totalExpenses = round2(directExp + otherExp + pmsCost);
      const netProfit = round2(grossIncome - totalExpenses);

      return {
        monthKey,
        label: shortName,
        grossIncome,
        totalExpenses,
        pmsCost,
        netProfit,
        breakeven: totalBreakeven,
        tripCount: b?.tripCount ?? 0,
      };
    });

    return { year: yr, months };
  });
}

export async function getTruckDetailBreakdown(
  plateNumber: string,
  year: number,
  month: number
): Promise<TruckBreakdownData | null> {
  const { start, end } = getMonthBounds(year, month);

  // All 5 queries execute in a single parallel Promise.all (zero sequential follow-up)
  const [truckRow, bookingRows, expenseRows, pmsRows, yearlyTrends] = await Promise.all([
    db
      .select({
        plateNumber: trucks.plateNumber,
        fleetType: trucks.fleetType,
        unitType: trucks.unitType,
        isSubcon: trucks.isSubcon,
        monthlyBreakeven: trucks.monthlyBreakeven,
      })
      .from(trucks)
      .where(eq(trucks.plateNumber, plateNumber))
      .then((rows) => rows[0] ?? null),

    db
      .select({
        id: booking.id,
        displayBookingNo: booking.displayBookingNo,
        pickupDate: booking.pickupDate,
        clientName: booking.clientName,
        ruta: booking.ruta,
        bookingDRNo: booking.bookingDRNo,
        plateNumber: booking.plateNumber,
        numberOfDrops: booking.numberOfDrops,
        clientRate: booking.clientRate,
        excessDropRate: booking.excessDropRate,
        truckerRate: booking.truckerRate,
        fuel: booking.fuel,
        rfidLoad: booking.rfidLoad,
        driverRate: booking.driverRate,
        helperRate: booking.helperRate,
      })
      .from(booking)
      .where(
        and(
          eq(booking.plateNumber, plateNumber),
          gte(booking.pickupDate, start),
          lte(booking.pickupDate, end),
          EXCLUDE_CANCELED_OR_FOUL
        )
      )
      .orderBy(desc(booking.pickupDate), desc(booking.displayBookingNo)),

    db
      .select({
        bookingId: tripExpenses.bookingId,
        expenseType: tripExpenses.expenseType,
        amount: tripExpenses.amount,
      })
      .from(tripExpenses)
      .innerJoin(booking, eq(tripExpenses.bookingId, booking.id))
      .where(
        and(
          eq(booking.plateNumber, plateNumber),
          gte(booking.pickupDate, start),
          lte(booking.pickupDate, end),
          EXCLUDE_CANCELED_OR_FOUL
        )
      ),

    db
      .select({
        id: pmsLogs.id,
        pmsDate: pmsLogs.pmsDate,
        serviceType: pmsLogs.serviceType,
        pmsOdo: pmsLogs.pmsOdo,
        cost: pmsLogs.cost,
        performedBy: pmsLogs.performedBy,
        remarks: pmsLogs.remarks,
      })
      .from(pmsLogs)
      .where(
        and(
          eq(pmsLogs.plateNumber, plateNumber),
          gte(pmsLogs.pmsDate, start),
          lte(pmsLogs.pmsDate, end)
        )
      )
      .orderBy(desc(pmsLogs.pmsDate)),

    getTruckYearlyTrends(plateNumber, year, true),
  ]);

  if (!truckRow) return null;

  const expensesMap = new Map<string, RawTripExpenseItem[]>();
  for (const row of expenseRows) {
    const list = expensesMap.get(row.bookingId);
    const item: RawTripExpenseItem = { expenseType: row.expenseType, amount: row.amount };
    if (list) list.push(item);
    else expensesMap.set(row.bookingId, [item]);
  }

  const enrichedBookings: RawTripFinancial[] = bookingRows.map((b) => ({
    ...b,
    expenses: expensesMap.get(b.id) ?? [],
  }));

  const trips = enrichedBookings.map((b) => calculateTripPerformance(b, truckRow.isSubcon));
  const pmsItems: TruckPmsLogItem[] = pmsRows.map((p) => ({
    id: p.id,
    pmsDate: p.pmsDate,
    serviceType: p.serviceType,
    pmsOdo: p.pmsOdo,
    cost: round2(toNum(p.cost)),
    performedBy: p.performedBy,
    remarks: p.remarks,
  }));

  const totalPmsCost = pmsItems.reduce((sum, p) => sum + p.cost, 0);
  const summary = summarizeTruckMonth(truckRow, enrichedBookings, totalPmsCost, pmsItems.length);

  return {
    summary,
    trips,
    pmsLogs: pmsItems,
    yearlyTrends,
  };
}
