import assert from "node:assert/strict";
import {
  emptyExpenseBreakdown,
  selectDashboardSpotlightTrucks,
  summarizeFleet,
  type TruckMonthlySummary,
} from "@/lib/utils/truckPerformance";
import { hasPermission } from "@/lib/safe-action";
import { UserRole } from "@/types/user";
import { getFleetTruckPerformanceAction } from "@/lib/actions/truckPerformance";

function makeTruck(
  overrides: Partial<TruckMonthlySummary> & Pick<TruckMonthlySummary, "plateNumber">
): TruckMonthlySummary {
  return {
    fleetType: "4WH",
    isSubcon: false,
    tripCount: 5,
    grossIncome: 50000,
    fuelAndRfid: 10000,
    crewCost: 5000,
    otherExpenses: 2000,
    cashAdvancesExcluded: 0,
    subconCost: 0,
    tripExpensesTotal: 17000,
    pmsCost: 0,
    pmsCount: 0,
    expenseBreakdown: emptyExpenseBreakdown(),
    totalExpenses: 17000,
    netProfit: 33000,
    breakevenTarget: 50000,
    status: "short",
    progressPct: 66,
    beyondPct: 0,
    variance: -17000,
    avgNetPerTrip: 6600,
    estTripsToBreakeven: 3,
    ...overrides,
  };
}

async function runTests() {
  console.log("Running Dashboard Truck Performance unit tests...\n");

  // 1. Spotlight selection prioritizes short trucks by lowest progressPct
  const mixed: TruckMonthlySummary[] = [
    makeTruck({ plateNumber: "HIT-1", status: "hit", progressPct: 120, netProfit: 80000 }),
    makeTruck({ plateNumber: "SHORT-MID", status: "short", progressPct: 55, netProfit: 27500 }),
    makeTruck({ plateNumber: "SHORT-LOW", status: "short", progressPct: 12, netProfit: 6000 }),
    makeTruck({ plateNumber: "SHORT-HIGH", status: "short", progressPct: 90, netProfit: 45000 }),
    makeTruck({ plateNumber: "SHORT-LOWEST", status: "short", progressPct: 5, netProfit: 2500 }),
  ];
  const top3Short = selectDashboardSpotlightTrucks(mixed, 3);
  assert.deepEqual(
    top3Short.map((t) => t.plateNumber),
    ["SHORT-LOWEST", "SHORT-LOW", "SHORT-MID"],
    "Should pick 3 most-behind short trucks ascending by progressPct"
  );
  console.log("  ✓ 1. Spotlight picks 3 lowest-progress short trucks");

  // 2. Backfills with highest netProfit non-short trucks when < 3 short trucks exist
  const partialShort: TruckMonthlySummary[] = [
    makeTruck({ plateNumber: "HIT-LOW", status: "hit", progressPct: 105, netProfit: 52000 }),
    makeTruck({ plateNumber: "HIT-TOP", status: "hit", progressPct: 150, netProfit: 95000 }),
    makeTruck({ plateNumber: "SHORT-1", status: "short", progressPct: 40, netProfit: 20000 }),
    makeTruck({ plateNumber: "NO-TARGET", status: "not_set", breakevenTarget: 0, progressPct: 0, netProfit: 60000 }),
  ];
  const backfilled = selectDashboardSpotlightTrucks(partialShort, 3);
  assert.deepEqual(
    backfilled.map((t) => t.plateNumber),
    ["SHORT-1", "HIT-TOP", "NO-TARGET"],
    "Should include short truck first, then backfill by highest netProfit"
  );
  console.log("  ✓ 2. Spotlight backfills by highest netProfit when < 3 short trucks");

  // 3. Empty & all-hit cases
  assert.deepEqual(selectDashboardSpotlightTrucks([], 3), []);
  const allHit = [
    makeTruck({ plateNumber: "A", status: "hit", netProfit: 10000 }),
    makeTruck({ plateNumber: "B", status: "hit", netProfit: 50000 }),
  ];
  assert.deepEqual(
    selectDashboardSpotlightTrucks(allHit, 3).map((t) => t.plateNumber),
    ["B", "A"]
  );
  console.log("  ✓ 3. Spotlight handles empty list and < limit trucks");

  // 4. FleetTotals hit/short derivation matches widget math
  const totals = summarizeFleet(partialShort);
  const hitCount = totals.trucksHitBreakeven;
  const targetedCount = totals.trucksWithTarget;
  const shortCount = Math.max(0, targetedCount - hitCount);
  assert.equal(hitCount, 2);
  assert.equal(targetedCount, 3);
  assert.equal(shortCount, 1);
  console.log("  ✓ 4. FleetTotals hit/short counts match widget derivation");

  // 5. RBAC: admin-only permission guard
  assert.equal(hasPermission(UserRole.ADMIN, [UserRole.ADMIN]), true);
  assert.equal(hasPermission("dispatcher", [UserRole.ADMIN]), false);
  assert.equal(hasPermission("", [UserRole.ADMIN]), false);
  console.log("  ✓ 5. RBAC hasPermission allows only admin role");

  // 6. Server action contract: includeTrends=false skips trends, default includes trends
  const noTrendsRes = await getFleetTruckPerformanceAction({
    year: 2026,
    month: 12,
    includeSubcon: false,
    includeTrends: false,
  });
  assert.equal(noTrendsRes?.serverError, undefined, "Action should not throw serverError");
  assert.equal(noTrendsRes?.data?.success, true, "Action should succeed");
  if (noTrendsRes?.data?.success) {
    assert.deepEqual(
      noTrendsRes.data.data.yearlyTrends,
      [],
      "includeTrends=false must return empty yearlyTrends"
    );
    assert.ok(Array.isArray(noTrendsRes.data.data.trucks));
    assert.equal(typeof noTrendsRes.data.data.totals.totalNetProfit, "number");
  }
  console.log("  ✓ 6. getFleetTruckPerformanceAction(includeTrends: false) returns summary without trends");

  const withTrendsRes = await getFleetTruckPerformanceAction({
    year: 2026,
    month: 12,
    includeSubcon: false,
  });
  assert.equal(withTrendsRes?.data?.success, true, "Default action call should succeed");
  if (withTrendsRes?.data?.success) {
    assert.ok(
      Array.isArray(withTrendsRes.data.data.yearlyTrends),
      "Default call should still return yearlyTrends array"
    );
  }
  console.log("  ✓ 7. getFleetTruckPerformanceAction default (includeTrends: true) remains backwards-compatible");

  console.log("\nAll 7 dashboard truck performance tests passed!");
  process.exit(0);
}

runTests().catch((err) => {
  console.error("\nTest failed:", err);
  process.exit(1);
});
