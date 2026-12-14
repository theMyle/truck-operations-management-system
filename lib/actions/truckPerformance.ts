"use server";

import { z } from "zod";
import { eq } from "drizzle-orm";
import { revalidatePath, revalidateTag, updateTag } from "next/cache";
import { adminActionClient } from "@/lib/safe-action";
import { db } from "@/lib/db";
import { trucks } from "@/lib/db/schema";
import {
  getFleetTruckPerformance,
  getTruckDetailBreakdown,
  getTruckYearlyTrends,
} from "@/lib/repositories/queries/truckPerformance";

function safeUpdateTag(tag: string) {
  try {
    updateTag(tag);
  } catch {
    try {
      revalidateTag(tag, "max");
    } catch {
      // Ignore if outside Next.js request context
    }
  }
}

export const getFleetTruckPerformanceAction = adminActionClient
  .inputSchema(
    z.object({
      year: z.number().int().min(2020).max(2100),
      month: z.number().int().min(1).max(12),
      includeSubcon: z.boolean().optional().default(false),
      includeTrends: z.boolean().optional().default(true),
    })
  )
  .action(async ({ parsedInput }) => {
    try {
      const { year, month, includeSubcon, includeTrends } = parsedInput;
      const [fleet, yearlyTrends] = await Promise.all([
        getFleetTruckPerformance(year, month, includeSubcon),
        includeTrends
          ? getTruckYearlyTrends("ALL", year, includeSubcon)
          : Promise.resolve([]),
      ]);
      return {
        success: true as const,
        data: {
          ...fleet,
          yearlyTrends,
        },
      };
    } catch (error) {
      console.error("getFleetTruckPerformanceAction error:", error);
      return {
        success: false as const,
        error: "Failed to load truck performance data.",
      };
    }
  });

export const getTruckBreakdownAction = adminActionClient
  .inputSchema(
    z.object({
      plateNumber: z.string().min(1),
      year: z.number().int().min(2020).max(2100),
      month: z.number().int().min(1).max(12),
    })
  )
  .action(async ({ parsedInput }) => {
    try {
      const data = await getTruckDetailBreakdown(
        parsedInput.plateNumber,
        parsedInput.year,
        parsedInput.month
      );
      if (!data) {
        return {
          success: false as const,
          error: "Truck not found.",
        };
      }
      return {
        success: true as const,
        data,
      };
    } catch (error) {
      console.error("getTruckBreakdownAction error:", error);
      return {
        success: false as const,
        error: "Failed to load truck breakdown.",
      };
    }
  });

export const updateTruckBreakevenAction = adminActionClient
  .inputSchema(
    z.object({
      plateNumber: z.string().min(1),
      monthlyBreakeven: z.coerce.number().min(0, "Break-even must be 0 or higher"),
    })
  )
  .action(async ({ parsedInput }) => {
    try {
      const formatted = parsedInput.monthlyBreakeven.toFixed(2);
      const [updated] = await db
        .update(trucks)
        .set({
          monthlyBreakeven: formatted,
          updatedAt: new Date(),
        })
        .where(eq(trucks.plateNumber, parsedInput.plateNumber))
        .returning({
          plateNumber: trucks.plateNumber,
          monthlyBreakeven: trucks.monthlyBreakeven,
        });

      if (!updated) {
        return {
          success: false as const,
          error: "Truck not found.",
        };
      }

      safeUpdateTag("trucks");
      revalidatePath("/truck-performance");
      revalidatePath("/registration");

      return {
        success: true as const,
        data: {
          plateNumber: updated.plateNumber,
          monthlyBreakeven: Number(updated.monthlyBreakeven) || 0,
        },
      };
    } catch (error) {
      console.error("updateTruckBreakevenAction error:", error);
      return {
        success: false as const,
        error: "Failed to update monthly break-even.",
      };
    }
  });
