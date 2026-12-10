import {
  calculateBreakEvenMetrics,
  calculateTripPerformance,
  classifyTripExpenseBucket,
  isCashAdvanceExpense,
  sumExpenseBreakdown,
  summarizeFleet,
  summarizeTruckMonth,
  toNum,
  type RawTripFinancial,
} from "@/lib/utils/truckPerformance";

function runTests() {
  console.log("Testing Truck Performance & Break-Even Calculations...\n");

  const ownTrip: RawTripFinancial = {
    id: "trip-1",
    displayBookingNo: 101,
    pickupDate: "2026-12-05",
    clientName: "LIMKETKAI",
    ruta: "TAYTAY TO MAKATI",
    bookingDRNo: "DR-001",
    plateNumber: "CAZ6990",
    numberOfDrops: 5, // 2 excess drops @ 300 = 600
    clientRate: "4500.00",
    excessDropRate: null,
    fuel: "1200.50",
    rfidLoad: "300.00",
    driverRate: "800.00",
    helperRate: "500.00",
    expenses: [
      { expenseType: "toll_fee", amount: "250.00" },
      { expenseType: "cash_advance", amount: "500.00" }, // excluded
      { expenseType: "Cash Advance, JUAN DELA CRUZ (Driver)", amount: "300.00" }, // excluded
      { expenseType: "repairs_maintenance", amount: "150.00" },
    ],
  };

  const ownResult = calculateTripPerformance(ownTrip, false);

  const customExcessTrip: RawTripFinancial = {
    ...ownTrip,
    id: "trip-2",
    excessDropRate: "1000.00",
    expenses: [],
  };
  const customExcessResult = calculateTripPerformance(customExcessTrip, false);

  const losingTrip: RawTripFinancial = {
    ...ownTrip,
    id: "trip-3",
    numberOfDrops: 1,
    clientRate: "2000.00",
    fuel: "1500.00",
    rfidLoad: "200.00",
    driverRate: "700.00",
    helperRate: "400.00",
    expenses: [{ expenseType: "transportation_penalties", amount: "500.00" }],
  };
  const losingResult = calculateTripPerformance(losingTrip, false);

  const subconTrip: RawTripFinancial = {
    id: "trip-sub-1",
    displayBookingNo: 201,
    pickupDate: "2026-12-06",
    clientName: "NESTLE",
    ruta: "LAGUNA TO MANILA",
    bookingDRNo: "DR-002",
    plateNumber: "SUB1234",
    numberOfDrops: 4, // 1 excess drop: client +300, subcon +200
    clientRate: "8000.00",
    truckerRate: "6500.00",
    fuel: "999.00", // ignored for subcon
    driverRate: "999.00", // ignored for subcon
  };
  const subconResult = calculateTripPerformance(subconTrip, true);

  const truckMonth = summarizeTruckMonth(
    { plateNumber: "CAZ6990", fleetType: "6W", isSubcon: false, monthlyBreakeven: "10000.00" },
    [ownTrip, ownTrip], // 2x net 1899.50 = 3799.00
    "1500.00", // PMS cost
    1
  );

  const hitTruck = summarizeTruckMonth(
    { plateNumber: "NGC2245", fleetType: "6W", isSubcon: false, monthlyBreakeven: "2000.00" },
    [ownTrip, ownTrip],
    "0.00",
    0
  );

  const zeroTripTruck = summarizeTruckMonth(
    { plateNumber: "NGO1247", fleetType: "4W", isSubcon: false, monthlyBreakeven: "50000.00" },
    [],
    "2500.00",
    1
  );

  const notSetTruck = summarizeTruckMonth(
    { plateNumber: "NGO1259", fleetType: "6W", isSubcon: false, monthlyBreakeven: "0.00" },
    [ownTrip],
    "0",
    0
  );

  const fleet = summarizeFleet([truckMonth, hitTruck, zeroTripTruck, notSetTruck]);

  const testCases: { desc: string; actual: unknown; expected: unknown }[] = [
    // toNum coercion
    { desc: "toNum parses comma-formatted string", actual: toNum("12,500.75"), expected: 12500.75 },
    { desc: "toNum handles null/empty safely", actual: toNum(null) + toNum(""), expected: 0 },

    // Cash advance detection
    { desc: "isCashAdvanceExpense detects 'cash_advance'", actual: isCashAdvanceExpense("cash_advance"), expected: true },
    { desc: "isCashAdvanceExpense detects formatted Cash Advance string", actual: isCashAdvanceExpense("Cash Advance, JUAN (Driver)"), expected: true },
    { desc: "isCashAdvanceExpense keeps toll_fee as operating expense", actual: isCashAdvanceExpense("toll_fee"), expected: false },

    // Own fleet trip P&L
    { desc: "Own trip gross income includes default excess drops (4500 + 600)", actual: ownResult.grossIncome, expected: 5100 },
    { desc: "Own trip fuel + RFID = 1500.50", actual: ownResult.fuelAndRfid, expected: 1500.5 },
    { desc: "Own trip crew cost = 1300", actual: ownResult.crewCost, expected: 1300 },
    { desc: "Own trip other expenses excludes Cash Advances (250 + 150)", actual: ownResult.otherExpenses, expected: 400 },
    { desc: "Own trip tracks excluded cash advances separately (500 + 300)", actual: ownResult.cashAdvancesExcluded, expected: 800 },
    { desc: "Own trip net profit = 5100 - 3200.50 = 1899.50", actual: ownResult.netProfit, expected: 1899.5 },

    // Custom excess drop override
    { desc: "Custom excess drop override applies (4500 + 1000)", actual: customExcessResult.grossIncome, expected: 5500 },

    // Negative margin trip
    { desc: "Losing trip returns negative net profit (2000 - 3300 = -1300)", actual: losingResult.netProfit, expected: -1300 },

    // Subcon trip P&L
    { desc: "Subcon trip gross income = 8000 + 300 = 8300", actual: subconResult.grossIncome, expected: 8300 },
    { desc: "Subcon trip cost = 6500 + 200 = 6700 (ignores fuel/driverRate)", actual: subconResult.totalExpense, expected: 6700 },
    { desc: "Subcon trip net margin = 1600", actual: subconResult.netProfit, expected: 1600 },

    // Monthly truck summary with PMS cost
    { desc: "Truck month deducts PMS cost (3799 - 1500 = 2299)", actual: truckMonth.netProfit, expected: 2299 },
    { desc: "Truck month break-even status is 'short'", actual: truckMonth.status, expected: "short" },
    { desc: "Truck month progressPct = 22.99%", actual: truckMonth.progressPct, expected: 22.99 },
    { desc: "Truck month estTripsToBreakeven = ceil(7701 / 1149.5) = 7", actual: truckMonth.estTripsToBreakeven, expected: 7 },

    // Hit / Boundary / Zero / Not Set cases
    { desc: "Hit truck status is 'hit' with uncapped progress (189.95%) and beyondPct (89.95%)", actual: `${hitTruck.status}:${hitTruck.progressPct}:${hitTruck.beyondPct}`, expected: "hit:189.95:89.95" },
    { desc: "Exact boundary equals 'hit' with 0 beyondPct", actual: `${calculateBreakEvenMetrics(50000, 50000, 10).status}:${calculateBreakEvenMetrics(50000, 50000, 10).beyondPct}`, expected: "hit:0" },
    { desc: "Zero-trip truck with PMS cost has negative netProfit (-2500) and null estTrips", actual: `${zeroTripTruck.netProfit}:${zeroTripTruck.estTripsToBreakeven}`, expected: "-2500:null" },
    { desc: "Not-set break-even truck has status 'not_set'", actual: notSetTruck.status, expected: "not_set" },

    // Fleet rollup
    { desc: "Fleet summary counts trucksWithTarget=3 and trucksHitBreakeven=1", actual: `${fleet.trucksWithTarget}:${fleet.trucksHitBreakeven}`, expected: "3:1" },

    // Expense category breakdown & sum invariant
    { desc: "classifyTripExpenseBucket maps gatepass/parking/passway/cash_out_fee", actual: `${classifyTripExpenseBucket("gatepass")}:${classifyTripExpenseBucket("parking_fee")}:${classifyTripExpenseBucket("passway")}:${classifyTripExpenseBucket("cash_out_fee")}`, expected: "gateAndParking:gateAndParking:passway:cashOutFee" },
    { desc: "Own trip category breakdown splits driver/helper/diesel/rfid/toll/repairs", actual: `${ownResult.expenseBreakdown.driverSalary}:${ownResult.expenseBreakdown.helperSalary}:${ownResult.expenseBreakdown.diesel}:${ownResult.expenseBreakdown.rfidLoad}:${ownResult.expenseBreakdown.tollFee}:${ownResult.expenseBreakdown.repairsMaintenance}`, expected: "800:500:1200.5:300:250:150" },
    { desc: "Own trip sumExpenseBreakdown equals totalExpense", actual: sumExpenseBreakdown(ownResult.expenseBreakdown), expected: ownResult.totalExpense },
    { desc: "Truck month sumExpenseBreakdown equals totalExpenses (incl. PMS)", actual: sumExpenseBreakdown(truckMonth.expenseBreakdown), expected: truckMonth.totalExpenses },
    { desc: "Fleet sumExpenseBreakdown equals totalExpenses", actual: sumExpenseBreakdown(fleet.expenseBreakdown), expected: fleet.totalExpenses },
  ];

  let passed = 0;
  testCases.forEach((tc, idx) => {
    const ok = tc.actual === tc.expected;
    if (ok) passed++;
    console.log(
      `[${ok ? "PASSED" : "FAILED"}] #${idx + 1}: ${tc.desc} => ${tc.actual} (expected ${tc.expected})`
    );
  });

  console.log(`\nSummary: ${passed} / ${testCases.length} passed.`);
  if (passed !== testCases.length) process.exit(1);
}

runTests();
