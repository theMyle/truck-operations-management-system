"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Badge,
  Box,
  Button,
  Center,
  Group,
  Loader,
  Menu,
  Paper,
  Stack,
  Text,
  Tooltip,
  UnstyledButton,
} from "@mantine/core";
import {
  IconChevronRight,
  IconDownload,
  IconFileSpreadsheet,
  IconFileTypePdf,
  IconTrendingUp,
  IconTruck,
} from "@tabler/icons-react";
import { CardHeader } from "./CardHeader";
import {
  getFleetTruckPerformanceAction,
  getTruckBreakdownAction,
} from "@/lib/actions/truckPerformance";
import {
  selectDashboardSpotlightTrucks,
  type FleetTotals,
  type TruckBreakdownData,
  type TruckMonthlySummary,
} from "@/lib/utils/truckPerformance";
import { useTruckPerformanceExport } from "@/hooks/useTruckPerformanceExport";
import { TruckBreakdownDrawer } from "@/components/truck-performance/TruckBreakdownDrawer";

const fmtPesoCompact = (val: number) =>
  `${val < 0 ? "-" : ""}₱${Math.abs(val).toLocaleString("en-PH", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  })}`;

const fmtPeso = (val: number) =>
  `${val < 0 ? "-" : ""}₱${Math.abs(val).toLocaleString("en-PH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

export interface TruckPerformanceWidgetInitialData {
  year: number;
  month: number;
  trucks: TruckMonthlySummary[];
  totals: FleetTotals;
}

interface TruckPerformanceWidgetProps {
  initialData?: TruckPerformanceWidgetInitialData | null;
}

function getPeriodMeta(year: number, month: number) {
  const dateObj = new Date(Date.UTC(year, month - 1, 1));
  const periodLabel = dateObj.toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
  const periodSlug = `${year}-${String(month).padStart(2, "0")}`;
  return { year, month, periodLabel, periodSlug };
}

function getManilaCurrentPeriod() {
  const manilaToday = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Manila",
  }).format(new Date());
  const [y, m] = manilaToday.split("-").map(Number);
  return getPeriodMeta(y, m);
}

export const TruckPerformanceWidget = ({
  initialData,
}: TruckPerformanceWidgetProps) => {
  const { year, month, periodLabel, periodSlug } = useMemo(
    () =>
      initialData
        ? getPeriodMeta(initialData.year, initialData.month)
        : getManilaCurrentPeriod(),
    [initialData]
  );

  const [trucks, setTrucks] = useState<TruckMonthlySummary[]>(
    initialData?.trucks ?? []
  );
  const [totals, setTotals] = useState<FleetTotals | null>(
    initialData?.totals ?? null
  );
  const [loading, setLoading] = useState(!initialData);

  // Quick truck breakdown drawer state
  const [drawerOpened, setDrawerOpened] = useState(false);
  const [selectedPlate, setSelectedPlate] = useState("");
  const [breakdownLoading, setBreakdownLoading] = useState(false);
  const [breakdownData, setBreakdownData] = useState<TruckBreakdownData | null>(
    null
  );

  const {
    exporting,
    exportFleetXlsx,
    exportFleetPdf,
    exportTruckXlsx,
    exportTruckPdf,
  } = useTruckPerformanceExport();

  useEffect(() => {
    if (initialData) return;
    let cancelled = false;
    getFleetTruckPerformanceAction({
      year,
      month,
      includeSubcon: false,
      includeTrends: false,
    }).then((res) => {
      if (cancelled) return;
      if (res?.data?.success && res.data.data) {
        setTrucks(res.data.data.trucks);
        setTotals(res.data.data.totals);
      }
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [initialData, year, month]);

  const handleOpenTruck = async (plateNumber: string) => {
    setSelectedPlate(plateNumber);
    setBreakdownData(null);
    setDrawerOpened(true);
    setBreakdownLoading(true);
    try {
      const res = await getTruckBreakdownAction({ plateNumber, year, month });
      if (res?.data?.success && res.data.data) {
        setBreakdownData(res.data.data);
      }
    } finally {
      setBreakdownLoading(false);
    }
  };

  // Prioritize trucks short of break-even (lowest progress first), then remaining trucks
  const spotlightTrucks = useMemo(
    () => selectDashboardSpotlightTrucks(trucks, 3),
    [trucks]
  );

  const hitCount = totals?.trucksHitBreakeven ?? 0;
  const targetedCount = totals?.trucksWithTarget ?? 0;
  const shortCount = Math.max(0, targetedCount - hitCount);
  const netProfit = totals?.totalNetProfit ?? 0;

  const statusColor =
    targetedCount === 0
      ? "gray"
      : shortCount === 0
        ? "teal"
        : hitCount > 0
          ? "orange"
          : "red";

  const statusLabel =
    targetedCount === 0
      ? "No Targets"
      : `${hitCount}/${targetedCount} Hit`;

  const hasShort = shortCount > 0;

  return (
    <>
      <Paper
        withBorder
        radius="md"
        p="md"
        h="100%"
        style={{ display: "flex", flexDirection: "column" }}
      >
        <CardHeader
          title="Truck Performance"
          subtitle={
            <Group gap={4} wrap="wrap">
              <Badge
                variant="light"
                color={loading ? "gray" : statusColor}
                radius="sm"
                styles={{ label: { fontSize: "9px" }, root: { height: 18 } }}
              >
                {loading ? "Loading..." : statusLabel}
              </Badge>

              <Menu position="bottom-end" withinPortal shadow="sm">
                <Menu.Target>
                  <Button
                    variant="light"
                    color="teal"
                    size="xs"
                    radius="md"
                    disabled={loading || !totals || trucks.length === 0}
                    loading={exporting}
                    leftSection={<IconDownload size={11} />}
                    styles={{
                      root: { height: 20, fontSize: "10px", padding: "0 6px" },
                    }}
                  >
                    Export
                  </Button>
                </Menu.Target>
                <Menu.Dropdown>
                  <Menu.Label>{periodLabel}</Menu.Label>
                  <Menu.Item
                    leftSection={
                      <IconFileTypePdf
                        size={14}
                        color="var(--mantine-color-red-6)"
                      />
                    }
                    onClick={() =>
                      totals &&
                      exportFleetPdf(trucks, totals, periodLabel, periodSlug)
                    }
                  >
                    Export PDF (.pdf)
                  </Menu.Item>
                  <Menu.Item
                    leftSection={
                      <IconFileSpreadsheet
                        size={14}
                        color="var(--mantine-color-green-6)"
                      />
                    }
                    onClick={() =>
                      totals &&
                      exportFleetXlsx(
                        trucks,
                        totals,
                        [],
                        periodLabel,
                        periodSlug
                      )
                    }
                  >
                    Export Excel (.xlsx)
                  </Menu.Item>
                </Menu.Dropdown>
              </Menu>

              <Button
                component={Link}
                href="/truck-performance"
                variant="light"
                color="blue"
                size="xs"
                radius="md"
                leftSection={<IconTrendingUp size={11} />}
                styles={{
                  root: { height: 20, fontSize: "10px", padding: "0 6px" },
                }}
              >
                View
              </Button>
            </Group>
          }
        />

        <Box style={{ flex: 1 }} mt="md">
          {loading ? (
            <Center h={100}>
              <Loader size="xs" />
            </Center>
          ) : (
            <Stack gap="xs">
              <Group grow gap={6}>
                <Paper withBorder p="6px" radius="sm">
                  <Text size="9px" c="dimmed" fw={700}>
                    HIT
                  </Text>
                  <Text fw={800} size="sm" c="teal">
                    {hitCount}
                  </Text>
                </Paper>
                <Paper withBorder p="6px" radius="sm">
                  <Text size="9px" c="orange" fw={700}>
                    SHORT
                  </Text>
                  <Text fw={800} size="sm" c={shortCount > 0 ? "orange" : "dimmed"}>
                    {shortCount}
                  </Text>
                </Paper>
                <Tooltip
                  label={
                    totals
                      ? `Income: ${fmtPeso(totals.totalGrossIncome)} · Expenses: ${fmtPeso(totals.totalExpenses)}`
                      : undefined
                  }
                  withArrow
                  fz={11}
                >
                  <Paper withBorder p="6px" radius="sm">
                    <Text size="9px" c="dimmed" fw={700}>
                      NET
                    </Text>
                    <Text
                      fw={800}
                      size="xs"
                      c={netProfit >= 0 ? "blue.6" : "red.6"}
                      style={{ whiteSpace: "nowrap" }}
                    >
                      {fmtPesoCompact(netProfit)}
                    </Text>
                  </Paper>
                </Tooltip>
              </Group>

              {/* Watchlist Section */}
              <Stack gap={6} mt="xs">
                <Group justify="space-between" align="center">
                  <Text
                    size="10px"
                    fw={800}
                    c="gray.7"
                    tt="uppercase"
                    lts={0.5}
                  >
                    {hasShort ? "Below Break-Even" : "Top Performers"} (
                    {spotlightTrucks.length})
                  </Text>
                  <Button
                    component={Link}
                    href="/truck-performance"
                    variant="subtle"
                    color="blue"
                    size="xs"
                    rightSection={<IconChevronRight size={12} />}
                    styles={{
                      root: { height: 18, fontSize: "10px", padding: 0 },
                    }}
                  >
                    Full Report
                  </Button>
                </Group>

                {spotlightTrucks.length > 0 ? (
                  spotlightTrucks.map((truck) => {
                    const isHit = truck.status === "hit";
                    const isShort = truck.status === "short";
                    const color = isHit ? "teal" : isShort ? "orange" : "gray";
                    const badgeLabel = isHit
                      ? truck.beyondPct > 0
                        ? `HIT +${truck.beyondPct.toFixed(0)}%`
                        : "HIT"
                      : isShort
                        ? `SHORT ${truck.progressPct.toFixed(0)}%`
                        : "NO TARGET";

                    return (
                      <UnstyledButton
                        key={truck.plateNumber}
                        onClick={() => handleOpenTruck(truck.plateNumber)}
                        style={{ width: "100%" }}
                      >
                        <Paper
                          withBorder
                          p="6px 10px"
                          radius="sm"
                          style={{
                            backgroundColor: "var(--mantine-color-gray-0)",
                            transition: "border-color 120ms ease",
                          }}
                        >
                          <Group
                            justify="space-between"
                            align="center"
                            wrap="nowrap"
                          >
                            <Group gap="xs" wrap="nowrap" style={{ minWidth: 0 }}>
                              <IconTruck
                                size={13}
                                color={`var(--mantine-color-${color}-6)`}
                                style={{ flexShrink: 0 }}
                              />
                              <Text size="11px" fw={800} truncate>
                                {truck.plateNumber}
                              </Text>
                              <Text size="10px" c="dimmed" truncate>
                                ({truck.tripCount} trip
                                {truck.tripCount === 1 ? "" : "s"})
                              </Text>
                            </Group>
                            <Group gap={6} wrap="nowrap" style={{ flexShrink: 0 }}>
                              <Text
                                size="10px"
                                fw={700}
                                c={truck.netProfit >= 0 ? "dark.6" : "red.6"}
                              >
                                {fmtPesoCompact(truck.netProfit)}
                              </Text>
                              <Badge
                                color={color}
                                variant="light"
                                size="xs"
                                radius="sm"
                                styles={{
                                  label: { fontSize: "8px", fontWeight: 800 },
                                }}
                              >
                                {badgeLabel}
                              </Badge>
                            </Group>
                          </Group>
                        </Paper>
                      </UnstyledButton>
                    );
                  })
                ) : (
                  <Text size="11px" c="dimmed" fs="italic">
                    No active truck performance data for {periodLabel}.
                  </Text>
                )}
              </Stack>
            </Stack>
          )}
        </Box>
      </Paper>

      <TruckBreakdownDrawer
        opened={drawerOpened}
        onClose={() => setDrawerOpened(false)}
        plateNumber={selectedPlate}
        periodLabel={periodLabel}
        loading={breakdownLoading}
        data={breakdownData}
        exporting={exporting}
        onExportXlsx={(d) => exportTruckXlsx(d, periodLabel, periodSlug)}
        onExportPdf={(d) => exportTruckPdf(d, periodLabel, periodSlug)}
      />
    </>
  );
};
