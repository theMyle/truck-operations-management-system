import { calculateExcessDropFee } from "./excessDrop";

export type BreakEvenStatus = "hit" | "short" | "not_set";

export interface RawTripExpenseItem {
  expenseType: string;
  amount: string | number | null | undefined;
}

export interface ExpenseCategoryBreakdown {
  driverSalary: number;
  helperSalary: number;
  diesel: number;
  rfidLoad: number;
  tollFee: number;
  repairsMaintenance: number;
  pmsCost: number;
  cashOutFee: number;
  passway: number;
  gateAndParking: number;
  penalties: number;
  otherMisc: number;
  subconRate: number;
}

export interface ExpenseCategoryRow {
  key: keyof ExpenseCategoryBreakdown;
  label: string;
  amount: number;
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
  driverSalary: number;
  helperSalary: number;
  diesel: number;
  rfidLoad: number;
  tollFee: number;
  fuelAndRfid: number;
  crewCost: number;
  otherExpenses: number;
  cashAdvancesExcluded: number;
  subconCost: number;
  expenseBreakdown: ExpenseCategoryBreakdown;
  totalExpense: number;
  netProfit: number;
}

export interface BreakEvenMetrics {
  breakevenTarget: number;
  status: BreakEvenStatus;
  progressPct: number;
  beyondPct: number;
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
  expenseBreakdown: ExpenseCategoryBreakdown;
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
  expenseBreakdown: ExpenseCategoryBreakdown;
  trucksWithTarget: number;
  trucksHitBreakeven: number;
}

export function emptyExpenseBreakdown(): ExpenseCategoryBreakdown {
  return {
    driverSalary: 0,
    helperSalary: 0,
    diesel: 0,
    rfidLoad: 0,
    tollFee: 0,
    repairsMaintenance: 0,
    pmsCost: 0,
    cashOutFee: 0,
    passway: 0,
    gateAndParking: 0,
    penalties: 0,
    otherMisc: 0,
    subconRate: 0,
  };
}

export function addExpenseBreakdowns(
  a: ExpenseCategoryBreakdown,
  b: ExpenseCategoryBreakdown
): ExpenseCategoryBreakdown {
  return {
    driverSalary: round2(a.driverSalary + b.driverSalary),
    helperSalary: round2(a.helperSalary + b.helperSalary),
    diesel: round2(a.diesel + b.diesel),
    rfidLoad: round2(a.rfidLoad + b.rfidLoad),
    tollFee: round2(a.tollFee + b.tollFee),
    repairsMaintenance: round2(a.repairsMaintenance + b.repairsMaintenance),
    pmsCost: round2(a.pmsCost + b.pmsCost),
    cashOutFee: round2(a.cashOutFee + b.cashOutFee),
    passway: round2(a.passway + b.passway),
    gateAndParking: round2(a.gateAndParking + b.gateAndParking),
    penalties: round2(a.penalties + b.penalties),
    otherMisc: round2(a.otherMisc + b.otherMisc),
    subconRate: round2(a.subconRate + b.subconRate),
  };
}

export const EXPENSE_CATEGORY_LABELS: {
  key: keyof ExpenseCategoryBreakdown;
  label: string;
}[] = [
  { key: "driverSalary", label: "Driver's Salary" },
  { key: "helperSalary", label: "Helper's Salary" },
  { key: "diesel", label: "Diesel / Fuel" },
  { key: "rfidLoad", label: "RFID Load" },
  { key: "tollFee", label: "Toll Fee" },
  { key: "repairsMaintenance", label: "Repairs & Maintenance" },
  { key: "pmsCost", label: "PMS / Maintenance" },
  { key: "cashOutFee", label: "Cash Out Fee" },
  { key: "passway", label: "Passway" },
  { key: "gateAndParking", label: "Gate Pass & Parking" },
  { key: "penalties", label: "Penalties" },
  { key: "otherMisc", label: "Other Expenses" },
  { key: "subconRate", label: "Subcon Trucker Rate" },
];

export function getExpenseCategoryRows(
  breakdown: ExpenseCategoryBreakdown,
  includeZeroCore = false
): ExpenseCategoryRow[] {
  const coreKeys = new Set<keyof ExpenseCategoryBreakdown>([
    "driverSalary",
    "helperSalary",
    "diesel",
    "rfidLoad",
    "tollFee",
  ]);
  return EXPENSE_CATEGORY_LABELS.filter(
    ({ key }) => breakdown[key] > 0 || (includeZeroCore && coreKeys.has(key))
  ).map(({ key, label }) => ({
    key,
    label,
    amount: breakdown[key],
  }));
}

export function sumExpenseBreakdown(b: ExpenseCategoryBreakdown): number {
  return round2(
    b.driverSalary +
      b.helperSalary +
      b.diesel +
      b.rfidLoad +
      b.tollFee +
      b.repairsMaintenance +
      b.pmsCost +
      b.cashOutFee +
      b.passway +
      b.gateAndParking +
      b.penalties +
      b.otherMisc +
      b.subconRate
  );
}

/**
 * Classifies a `tripExpenses.expenseType` string into a canonical operating bucket
 * (returns `null` for Cash Advance payroll advances so they are excluded from P&L).
 */
export function classifyTripExpenseBucket(
  expenseType: string | null | undefined
):
  | "rfidLoad"
  | "tollFee"
  | "repairsMaintenance"
  | "cashOutFee"
  | "passway"
  | "gateAndParking"
  | "penalties"
  | "otherMisc"
  | null {
  if (isCashAdvanceExpense(expenseType)) return null;
  const norm = (expenseType ?? "").trim().toLowerCase().replace(/\s+/g, "_");
  if (norm === "toll_fee" || norm === "toll") return "tollFee";
  if (norm === "rfid_load" || norm === "rfid") return "rfidLoad";
  if (norm === "repairs_maintenance" || norm.includes("repair")) return "repairsMaintenance";
  if (norm === "cash_out_fee") return "cashOutFee";
  if (norm === "passway") return "passway";
  if (
    norm === "gate_pass" ||
    norm === "gatepass" ||
    norm === "gate_fee" ||
    norm === "parking" ||
    norm === "parking_fee"
  ) {
    return "gateAndParking";
  }
  if (norm === "transportation_penalties" || norm.includes("penalt")) return "penalties";
  return "otherMisc";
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
  const breakdown = emptyExpenseBreakdown();

  if (isSubcon) {
    const subconExcess = calculateExcessDropFee(trip.numberOfDrops, true);
    const subconCost = round2(toNum(trip.truckerRate) + subconExcess);
    breakdown.subconRate = subconCost;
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
      driverSalary: 0,
      helperSalary: 0,
      diesel: 0,
      rfidLoad: 0,
      tollFee: 0,
      fuelAndRfid: 0,
      crewCost: 0,
      otherExpenses: 0,
      cashAdvancesExcluded: 0,
      subconCost,
      expenseBreakdown: breakdown,
      totalExpense: subconCost,
      netProfit,
    };
  }

  breakdown.driverSalary = round2(toNum(trip.driverRate));
  breakdown.helperSalary = round2(toNum(trip.helperRate));
  breakdown.diesel = round2(toNum(trip.fuel));
  breakdown.rfidLoad = round2(toNum(trip.rfidLoad));

  let otherExpensesRaw = 0;
  let cashAdvancesRaw = 0;
  for (const item of trip.expenses ?? []) {
    const amt = toNum(item.amount);
    const bucket = classifyTripExpenseBucket(item.expenseType);
    if (bucket === null) {
      cashAdvancesRaw += amt;
    } else {
      breakdown[bucket] = round2(breakdown[bucket] + amt);
      otherExpensesRaw += amt;
    }
  }

  const fuelAndRfid = round2(breakdown.diesel + toNum(trip.rfidLoad));
  const crewCost = round2(breakdown.driverSalary + breakdown.helperSalary);
  const otherExpenses = round2(otherExpensesRaw);
  const cashAdvancesExcluded = round2(cashAdvancesRaw);
  const totalExpense = sumExpenseBreakdown(breakdown);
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
    driverSalary: breakdown.driverSalary,
    helperSalary: breakdown.helperSalary,
    diesel: breakdown.diesel,
    rfidLoad: breakdown.rfidLoad,
    tollFee: breakdown.tollFee,
    fuelAndRfid,
    crewCost,
    otherExpenses,
    cashAdvancesExcluded,
    subconCost: 0,
    expenseBreakdown: breakdown,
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
      beyondPct: 0,
      variance: round2(actualAmount),
      avgNetPerTrip,
      estTripsToBreakeven: null,
    };
  }

  const variance = round2(actualAmount - breakevenTarget);
  const status: BreakEvenStatus = actualAmount >= breakevenTarget ? "hit" : "short";
  const progressPct = round2(Math.max(0, (actualAmount / breakevenTarget) * 100));
  const beyondPct = status === "hit" ? round2(Math.max(0, progressPct - 100)) : 0;
  const estTripsToBreakeven =
    status === "short" && avgNetPerTrip > 0
      ? Math.ceil((breakevenTarget - actualAmount) / avgNetPerTrip)
      : null;

  return {
    breakevenTarget,
    status,
    progressPct,
    beyondPct,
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
  let expenseBreakdown = emptyExpenseBreakdown();

  for (const row of computedTrips) {
    grossIncome += row.grossIncome;
    fuelAndRfid += row.fuelAndRfid;
    crewCost += row.crewCost;
    otherExpenses += row.otherExpenses;
    cashAdvancesExcluded += row.cashAdvancesExcluded;
    subconCost += row.subconCost;
    tripExpensesTotal += row.totalExpense;
    expenseBreakdown = addExpenseBreakdowns(expenseBreakdown, row.expenseBreakdown);
  }

  const pmsCost = round2(toNum(pmsCostRaw));
  expenseBreakdown.pmsCost = pmsCost;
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
    expenseBreakdown,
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
  let expenseBreakdown = emptyExpenseBreakdown();

  for (const t of trucks) {
    totalTrips += t.tripCount;
    totalGrossIncome += t.grossIncome;
    totalTripExpenses += t.tripExpensesTotal;
    totalPmsCost += t.pmsCost;
    totalExpenses += t.totalExpenses;
    totalNetProfit += t.netProfit;
    expenseBreakdown = addExpenseBreakdowns(expenseBreakdown, t.expenseBreakdown);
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
    expenseBreakdown,
    trucksWithTarget,
    trucksHitBreakeven,
  };
}

/**
 * Selects up to `limit` spotlight trucks for the dashboard summary widget:
 * prioritizes trucks currently short of break-even (lowest progress first),
 * then backfills with remaining trucks sorted by highest net profit.
 */
export function selectDashboardSpotlightTrucks(
  trucks: TruckMonthlySummary[],
  limit = 3
): TruckMonthlySummary[] {
  const shortTrucks = trucks
    .filter((t) => t.status === "short")
    .sort((a, b) => a.progressPct - b.progressPct);
  if (shortTrucks.length >= limit) return shortTrucks.slice(0, limit);
  const others = trucks
    .filter((t) => t.status !== "short")
    .sort((a, b) => b.netProfit - a.netProfit);
  return [...shortTrucks, ...others].slice(0, limit);
}
