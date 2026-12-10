import { redirect } from "next/navigation";
import { getServerUserRole, hasPermission } from "@/lib/safe-action";
import { UserRole } from "@/types/user";
import {
  getFleetTruckPerformance,
  getTruckYearlyTrends,
} from "@/lib/repositories/queries/truckPerformance";
import { TruckPerformanceClient } from "@/components/truck-performance/TruckPerformanceClient";

export const dynamic = "force-dynamic";

export default async function TruckPerformancePage() {
  const { userId, role } = await getServerUserRole();

  if (!userId || !hasPermission(role, [UserRole.ADMIN])) {
    redirect("/default");
  }

  // Current month/year in Asia/Manila timezone (avoids UTC day-shift before 8:00 AM)
  const manilaToday = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Manila",
  }).format(new Date());
  const [yearStr, monthStr] = manilaToday.split("-");
  const initialYear = Number(yearStr);
  const initialMonth = Number(monthStr);

  const [fleet, yearlyTrends] = await Promise.all([
    getFleetTruckPerformance(initialYear, initialMonth, false),
    getTruckYearlyTrends("ALL", initialYear, false),
  ]);

  return (
    <TruckPerformanceClient
      initialYear={initialYear}
      initialMonth={initialMonth}
      initialTrucks={fleet.trucks}
      initialTotals={fleet.totals}
      initialYearlyTrends={yearlyTrends}
    />
  );
}
