"use client";

import React, { useMemo } from "react";
import { Badge, Box, Group, Paper, Stack, Text } from "@mantine/core";
import { CompositeChart } from "@mantine/charts";
import type { TruckTrendPoint, YearlyTrendGroup } from "@/lib/utils/truckPerformance";

interface TooltipPayloadItem {
  name?: string | number;
  value?: number | string | null;
  color?: string;
  payload?: Record<string, unknown>;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: readonly TooltipPayloadItem[];
  label?: string | number;
}

const fmtPeso = (val: number) =>
  `${val < 0 ? "-" : ""}₱${Math.abs(val).toLocaleString("en-PH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const fmtAxis = (val: number) => {
  const abs = Math.abs(val);
  if (abs >= 1_000_000) return `₱${(val / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `₱${Math.round(val / 1_000)}k`;
  return `₱${val}`;
};

const CustomTrendTooltip = ({ active, payload, label }: CustomTooltipProps) => {
  if (!active || !payload || !payload.length) return null;

  const row = payload[0]?.payload;
  const fullLabel = typeof row?.fullLabel === "string" ? row.fullLabel : String(label ?? "");
  const trips = typeof row?.tripCount === "number" ? row.tripCount : null;
  const breakeven = typeof row?.breakeven === "number" ? row.breakeven : 0;

  return (
    <Paper
      withBorder
      shadow="md"
      radius="md"
      p="xs"
      style={{
        backgroundColor: "rgba(255, 255, 255, 0.98)",
        backdropFilter: "blur(6px)",
        borderColor: "var(--mantine-color-gray-3)",
        minWidth: 185,
      }}
    >
      <Text
        size="xs"
        fw={800}
        c="gray.8"
        mb={4}
        pb={2}
        style={{ borderBottom: "1px solid var(--mantine-color-gray-2)" }}
      >
        {fullLabel}
      </Text>
      <Stack gap={4}>
        {payload.map((item, idx) => {
          if (item.value === null || item.value === undefined) return null;
          const num = Number(item.value) || 0;
          return (
            <Group key={idx} justify="space-between" gap="xs">
              <Group gap={6}>
                <Box
                  w={8}
                  h={8}
                  style={{
                    backgroundColor: item.color,
                    borderRadius: "50%",
                    flexShrink: 0,
                  }}
                />
                <Text size="11px" fw={600} c="gray.7">
                  {String(item.name)}:
                </Text>
              </Group>
              <Text
                size="11px"
                fw={800}
                c={item.name === "Net Profit" && num < 0 ? "red.7" : "gray.9"}
              >
                {fmtPeso(num)}
              </Text>
            </Group>
          );
        })}

        {breakeven > 0 && (
          <Group
            justify="space-between"
            gap="xs"
            pt={3}
            style={{ borderTop: "1px dashed var(--mantine-color-gray-3)" }}
          >
            <Text size="10px" fw={700} c="orange.7">
              Break-Even Target:
            </Text>
            <Text size="11px" fw={800} c="orange.8">
              {fmtPeso(breakeven)}
            </Text>
          </Group>
        )}

        {trips !== null && (
          <Group justify="space-between" gap="xs">
            <Text size="10px" fw={700} c="dimmed">
              Trips:
            </Text>
            <Text size="11px" fw={800} c="blue.8">
              {trips}
            </Text>
          </Group>
        )}
      </Stack>
    </Paper>
  );
};

interface TruckPerformanceChartProps {
  data: TruckTrendPoint[];
  year: number;
  breakevenTarget?: number;
  height?: number;
  title?: string;
}

export function TruckPerformanceChart({
  data,
  year,
  breakevenTarget = 0,
  height = 240,
  title,
}: TruckPerformanceChartProps) {
  const chartData = useMemo(
    () =>
      data.map((d) => ({
        label: d.label,
        fullLabel: `${d.label} ${year}`,
        "Gross Income": d.grossIncome,
        "Total Expenses": d.totalExpenses,
        "Net Profit": d.netProfit,
        tripCount: d.tripCount,
        breakeven: breakevenTarget > 0 ? breakevenTarget : d.breakeven,
      })),
    [data, year, breakevenTarget]
  );

  const yearStats = useMemo(() => {
    let trips = 0;
    let net = 0;
    for (const d of data) {
      trips += d.tripCount;
      net += d.netProfit;
    }
    return { trips, net };
  }, [data]);

  const cursorStyle = {
    fill: "rgba(59, 130, 246, 0.08)",
    stroke: "rgba(59, 130, 246, 0.25)",
    strokeDasharray: "4 4",
  };

  return (
    <Stack gap="xs">
      <Group justify="space-between" align="center" wrap="wrap" gap="xs">
        <Group gap={8}>
          <Badge size="sm" variant="filled" color="blue.7">
            {year}
          </Badge>
          {title && (
            <Text size="xs" fw={800} c="gray.8">
              {title}
            </Text>
          )}
          <Text size="10px" c="dimmed" fw={600}>
            · {yearStats.trips} trips · YTD Net:{" "}
            <Text span fw={800} c={yearStats.net >= 0 ? "teal.7" : "red.7"}>
              {fmtPeso(yearStats.net)}
            </Text>
          </Text>
        </Group>

        <Group gap="sm">
          <Group gap={5}>
            <Box w={9} h={9} bg="blue.6" style={{ borderRadius: 2 }} />
            <Text size="10px" fw={700} c="dimmed">
              Gross Income
            </Text>
          </Group>
          <Group gap={5}>
            <Box w={9} h={9} bg="red.4" style={{ borderRadius: 2 }} />
            <Text size="10px" fw={700} c="dimmed">
              Total Expenses
            </Text>
          </Group>
          <Group gap={5}>
            <Box w={9} h={9} bg="teal.6" style={{ borderRadius: "50%" }} />
            <Text size="10px" fw={700} c="dimmed">
              Net Profit
            </Text>
          </Group>
          {breakevenTarget > 0 && (
            <Group gap={5}>
              <Box
                w={12}
                h={2}
                style={{
                  borderTop: "2px dashed var(--mantine-color-orange-6)",
                }}
              />
              <Text size="10px" fw={700} c="orange.7">
                Break-Even ({fmtPeso(breakevenTarget)})
              </Text>
            </Group>
          )}
        </Group>
      </Group>

      <Box style={{ minHeight: height }}>
        <CompositeChart
          h={height}
          data={chartData}
          dataKey="label"
          series={[
            { name: "Gross Income", color: "blue.6", type: "bar" },
            { name: "Total Expenses", color: "red.4", type: "bar" },
            { name: "Net Profit", color: "teal.6", type: "line" },
          ]}
          curveType="monotone"
          withLegend={false}
          withDots={true}
          dotProps={{ r: 3 }}
          tickLine="y"
          gridAxis="xy"
          tooltipAnimationDuration={150}
          xAxisProps={{
            interval: 0,
            tick: { fontSize: 10, fill: "var(--mantine-color-dimmed)" },
          }}
          yAxisProps={{
            tickFormatter: fmtAxis,
            tick: { fontSize: 10, fill: "var(--mantine-color-dimmed)" },
            width: 58,
          }}
          referenceLines={
            breakevenTarget > 0
              ? [
                  {
                    y: breakevenTarget,
                    label: "Break-Even",
                    color: "orange.6",
                    strokeDasharray: "4 4",
                  },
                ]
              : undefined
          }
          tooltipProps={{
            content: (props) => (
              <CustomTrendTooltip
                active={props.active}
                payload={props.payload as readonly TooltipPayloadItem[] | undefined}
                label={props.label}
              />
            ),
            cursor: cursorStyle,
          }}
        />
      </Box>
    </Stack>
  );
}

interface TruckYearlyTrendsStackProps {
  yearlyTrends: YearlyTrendGroup[];
  breakevenTarget?: number;
  height?: number;
  titlePrefix: string;
}

/**
 * Renders one monthly graph per calendar year stacked vertically:
 * newest year on top, previous year(s) below.
 */
export function TruckYearlyTrendsStack({
  yearlyTrends,
  breakevenTarget = 0,
  height = 240,
  titlePrefix,
}: TruckYearlyTrendsStackProps) {
  return (
    <Stack gap="sm">
      {yearlyTrends.map((group) => (
        <Paper key={group.year} withBorder radius="md" p="md" bg="white">
          <TruckPerformanceChart
            data={group.months}
            year={group.year}
            breakevenTarget={breakevenTarget}
            height={height}
            title={`${titlePrefix} (Jan – Dec)`}
          />
        </Paper>
      ))}
    </Stack>
  );
}
