import { calculateExcessDropFee } from "./excessDrop";

export type BreakEvenStatus = "hit" | "short" | "not_set";

export interface RawTripExpenseItem {
  expenseType: string;
  amount: string | number | null | undefined;
}

export interface RawTripFinancial {
  id: string;
  displayBookingNo?: number | null;
  pickupDate: string;
  clientName: string;
  ruta: string;
  bookingDRNo: string;
  plateNumber: string;
  numberOfDrops?: number | null;
  clientRate?: string | number | null;
  excessDropRate?: string | number | null;
  truckerRate?: string | number | null;
  fuel?: string | number | null;
  rfidLoad?: string | number | null;
  driverRate?: string | number | null;
  helperRate?: string | number | null;
  expenses?: RawTripExpenseItem[];
}

export interface TripPerformanceRow {
  id: string;
  displayBookingNo: number | null;
  pickupDate: string;
  clientName: string;
  ruta: string;
  bookingDRNo: string;
  baseIncome: number;
  excessDropFee: number;
  grossIncome: number;
  fuelAndRfid: number;
  crewCost: number;
  otherExpenses: number;
  cashAdvancesExcluded: number;
  subconCost: number;
  totalExpense: number;
  netProfit: number;
}

export interface BreakEvenMetrics {
  breakevenTarget: number;
  status: BreakEvenStatus;
  progressPct: number;
  variance: number;
  avgNetPerTrip: number;
  estTripsToBreakeven: number | null;
}

export interface TruckPerformanceInput {
  plateNumber: string;
  fleetType: string | null;
  unitType?: string | null;
  isSubcon: boolean;
  monthlyBreakeven?: string | number | null;
}

export interface TruckMonthlySummary extends BreakEvenMetrics {
  plateNumber: string;
  fleetType: string;
  isSubcon: boolean;
  tripCount: number;
  grossIncome: number;
  fuelAndRfid: number;
  crewCost: number;
  otherExpenses: number;
  cashAdvancesExcluded: number;
  subconCost: number;
  tripExpensesTotal: number;
  pmsCost: number;
  pmsCount: number;
  totalExpenses: number;
  netProfit: number;
}

export interface TruckTrendPoint {
  monthKey: string; // YYYY-MM
  label: string; // e.g. "Oct"
  grossIncome: number;
  totalExpenses: number;
  pmsCost: number;
  netProfit: number;
  breakeven: number;
  tripCount: number;
}

export interface YearlyTrendGroup {
  year: number;
  months: TruckTrendPoint[];
}

export interface TruckPmsLogItem {
  id: string;
  pmsDate: string;
  serviceType: string;
  pmsOdo: number;
  cost: number;
  performedBy: string | null;
  remarks: string | null;
}

export interface TruckBreakdownData {
  summary: TruckMonthlySummary;
  trips: TripPerformanceRow[];
  pmsLogs: TruckPmsLogItem[];
  yearlyTrends: YearlyTrendGroup[];
}

export interface FleetTotals {
  truckCount: number;
  totalTrips: number;
  totalGrossIncome: number;
  totalTripExpenses: number;
  totalPmsCost: number;
  totalExpenses: number;
  totalNetProfit: number;
  trucksWithTarget: number;
  trucksHitBreakeven: number;
}

export function toNum(val: string | number | null | undefined): number {
  if (val === null || val === undefined || val === "") return 0;
  if (typeof val === "number") return Number.isFinite(val) ? val : 0;
  const cleaned = val.replace(/,/g, "").trim();
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function round2(val: number): number {
  return Math.round((val + Number.EPSILON) * 100) / 100;
}

/**
 * Cash Advance rows in `tripExpenses` are payroll advances deducted from
 * `driverRate` / `helperRate`. Exclude them from operating P&L expenses to
 * avoid double-counting crew labor.
 */
export function isCashAdvanceExpense(expenseType: string | null | undefined): boolean {
  if (!expenseType) return false;
  const lower = expenseType.trim().toLowerCase();
  return lower === "cash_advance" || lower.startsWith("cash advance");
}

export function calculateTripPerformance(
  trip: RawTripFinancial,
  isSubcon: boolean
): TripPerformanceRow {
  const baseIncome = round2(toNum(trip.clientRate));
  const excessDropFee = round2(
    calculateExcessDropFee(trip.numberOfDrops, false, trip.excessDropRate)
  );
  const grossIncome = round2(baseIncome + excessDropFee);

  if (isSubcon) {
    const subconExcess = calculateExcessDropFee(trip.numberOfDrops, true);
    const subconCost = round2(toNum(trip.truckerRate) + subconExcess);
    const netProfit = round2(grossIncome - subconCost);

    return {
      id: trip.id,
      displayBookingNo: trip.displayBookingNo ?? null,
      pickupDate: trip.pickupDate,
      clientName: trip.clientName,
      ruta: trip.ruta,
      bookingDRNo: trip.bookingDRNo,
      baseIncome,
      excessDropFee,
      grossIncome,
      fuelAndRfid: 0,
      crewCost: 0,
      otherExpenses: 0,
      cashAdvancesExcluded: 0,
      subconCost,
      totalExpense: subconCost,
      netProfit,
    };
  }

  const fuelAndRfid = round2(toNum(trip.fuel) + toNum(trip.rfidLoad));
  const crewCost = round2(toNum(trip.driverRate) + toNum(trip.helperRate));

  let otherExpensesRaw = 0;
  let cashAdvancesRaw = 0;
  for (const item of trip.expenses ?? []) {
    const amt = toNum(item.amount);
    if (isCashAdvanceExpense(item.expenseType)) {
      cashAdvancesRaw += amt;
    } else {
      otherExpensesRaw += amt;
    }
  }

  const otherExpenses = round2(otherExpensesRaw);
  const cashAdvancesExcluded = round2(cashAdvancesRaw);
  const totalExpense = round2(fuelAndRfid + crewCost + otherExpenses);
  const netProfit = round2(grossIncome - totalExpense);

  return {
    id: trip.id,
    displayBookingNo: trip.displayBookingNo ?? null,
    pickupDate: trip.pickupDate,
    clientName: trip.clientName,
    ruta: trip.ruta,
    bookingDRNo: trip.bookingDRNo,
    baseIncome,
    excessDropFee,
    grossIncome,
    fuelAndRfid,
    crewCost,
    otherExpenses,
    cashAdvancesExcluded,
    subconCost: 0,
    totalExpense,
    netProfit,
  };
}

export function calculateBreakEvenMetrics(
  actualAmount: number,
  monthlyBreakeven: string | number | null | undefined,
  tripCount: number
): BreakEvenMetrics {
  const breakevenTarget = round2(Math.max(0, toNum(monthlyBreakeven)));
  const avgNetPerTrip = tripCount > 0 ? round2(actualAmount / tripCount) : 0;

  if (breakevenTarget <= 0) {
    return {
      breakevenTarget: 0,
      status: "not_set",
      progressPct: 0,
      variance: round2(actualAmount),
      avgNetPerTrip,
      estTripsToBreakeven: null,
    };
  }

  const variance = round2(actualAmount - breakevenTarget);
  const status: BreakEvenStatus = actualAmount >= breakevenTarget ? "hit" : "short";
  const progressPct = round2(
    Math.max(0, Math.min(100, (actualAmount / breakevenTarget) * 100))
  );
  const estTripsToBreakeven =
    status === "short" && avgNetPerTrip > 0
      ? Math.ceil((breakevenTarget - actualAmount) / avgNetPerTrip)
      : null;

  return {
    breakevenTarget,
    status,
    progressPct,
    variance,
    avgNetPerTrip,
    estTripsToBreakeven,
  };
}

export function summarizeTruckMonth(
  truck: TruckPerformanceInput,
  trips: RawTripFinancial[],
  pmsCostRaw: string | number | null | undefined,
  pmsCount = 0
): TruckMonthlySummary {
  const computedTrips = trips.map((t) => calculateTripPerformance(t, truck.isSubcon));

  let grossIncome = 0;
  let fuelAndRfid = 0;
  let crewCost = 0;
  let otherExpenses = 0;
  let cashAdvancesExcluded = 0;
  let subconCost = 0;
  let tripExpensesTotal = 0;

  for (const row of computedTrips) {
    grossIncome += row.grossIncome;
    fuelAndRfid += row.fuelAndRfid;
    crewCost += row.crewCost;
    otherExpenses += row.otherExpenses;
    cashAdvancesExcluded += row.cashAdvancesExcluded;
    subconCost += row.subconCost;
    tripExpensesTotal += row.totalExpense;
  }

  const pmsCost = round2(toNum(pmsCostRaw));
  const totalExpenses = round2(tripExpensesTotal + pmsCost);
  const netProfit = round2(grossIncome - totalExpenses);
  const breakEven = calculateBreakEvenMetrics(
    netProfit,
    truck.monthlyBreakeven,
    computedTrips.length
  );

  return {
    plateNumber: truck.plateNumber,
    fleetType: truck.fleetType || truck.unitType || "—",
    isSubcon: truck.isSubcon,
    tripCount: computedTrips.length,
    grossIncome: round2(grossIncome),
    fuelAndRfid: round2(fuelAndRfid),
    crewCost: round2(crewCost),
    otherExpenses: round2(otherExpenses),
    cashAdvancesExcluded: round2(cashAdvancesExcluded),
    subconCost: round2(subconCost),
    tripExpensesTotal: round2(tripExpensesTotal),
    pmsCost,
    pmsCount,
    totalExpenses,
    netProfit,
    ...breakEven,
  };
}

export function summarizeFleet(trucks: TruckMonthlySummary[]): FleetTotals {
  let totalTrips = 0;
  let totalGrossIncome = 0;
  let totalTripExpenses = 0;
  let totalPmsCost = 0;
  let totalExpenses = 0;
  let totalNetProfit = 0;
  let trucksWithTarget = 0;
  let trucksHitBreakeven = 0;

  for (const t of trucks) {
    totalTrips += t.tripCount;
    totalGrossIncome += t.grossIncome;
    totalTripExpenses += t.tripExpensesTotal;
    totalPmsCost += t.pmsCost;
    totalExpenses += t.totalExpenses;
    totalNetProfit += t.netProfit;
    if (t.breakevenTarget > 0) {
      trucksWithTarget++;
      if (t.status === "hit") trucksHitBreakeven++;
    }
  }

  return {
    truckCount: trucks.length,
    totalTrips,
    totalGrossIncome: round2(totalGrossIncome),
    totalTripExpenses: round2(totalTripExpenses),
    totalPmsCost: round2(totalPmsCost),
    totalExpenses: round2(totalExpenses),
    totalNetProfit: round2(totalNetProfit),
    trucksWithTarget,
    trucksHitBreakeven,
  };
}
