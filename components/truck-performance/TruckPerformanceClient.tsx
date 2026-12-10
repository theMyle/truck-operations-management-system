"use client";

import React, { useCallback, useMemo, useRef, useState } from "react";
import {
  ActionIcon,
  Badge,
  Button,
  Center,
  Group,
  Loader,
  Menu,
  Modal,
  NumberInput,
  Pagination,
  Paper,
  Progress,
  ScrollArea,
  SegmentedControl,
  Select,
  SimpleGrid,
  Stack,
  Switch,
  Table,
  Text,
  TextInput,
  Tooltip,
  UnstyledButton,
} from "@mantine/core";
import { notifications } from "@mantine/notifications";
import {
  IconChartLine,
  IconCheck,
  IconDownload,
  IconFileSpreadsheet,
  IconFileTypePdf,
  IconPencil,
  IconRefresh,
  IconReportMoney,
  IconSearch,
  IconTable,
} from "@tabler/icons-react";
import {
  getFleetTruckPerformanceAction,
  getTruckBreakdownAction,
  updateTruckBreakevenAction,
} from "@/lib/actions/truckPerformance";
import {
  getExpenseCategoryRows,
  summarizeFleet,
  type BreakEvenStatus,
  type FleetTotals,
  type TruckBreakdownData,
  type TruckMonthlySummary,
  type YearlyTrendGroup,
} from "@/lib/utils/truckPerformance";
import { useTruckPerformanceExport } from "@/hooks/useTruckPerformanceExport";
import { TruckYearlyTrendsStack } from "./TruckPerformanceChart";
import { TruckBreakdownDrawer } from "./TruckBreakdownDrawer";

const FLEET_PAGE_SIZE = 10;

const MONTHS = [
  { value: "1", label: "January" },
  { value: "2", label: "February" },
  { value: "3", label: "March" },
  { value: "4", label: "April" },
  { value: "5", label: "May" },
  { value: "6", label: "June" },
  { value: "7", label: "July" },
  { value: "8", label: "August" },
  { value: "9", label: "September" },
  { value: "10", label: "October" },
  { value: "11", label: "November" },
  { value: "12", label: "December" },
];

const headerCellStyle: React.CSSProperties = {
  fontSize: "9px",
  fontWeight: 800,
  textTransform: "uppercase",
  letterSpacing: "0.7px",
  color: "var(--mantine-color-gray-6)",
  whiteSpace: "nowrap",
  padding: "8px 10px",
  backgroundColor: "var(--mantine-color-gray-0)",
};

const cellStyle: React.CSSProperties = {
  fontSize: "11px",
  fontWeight: 600,
  whiteSpace: "nowrap",
  padding: "8px 10px",
};

const fmtPeso = (val: number) =>
  `${val < 0 ? "-" : ""}₱${Math.abs(val).toLocaleString("en-PH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

interface TruckPerformanceClientProps {
  initialYear: number;
  initialMonth: number;
  initialTrucks: TruckMonthlySummary[];
  initialTotals: FleetTotals;
  initialYearlyTrends: YearlyTrendGroup[];
}

export function TruckPerformanceClient({
  initialYear,
  initialMonth,
  initialTrucks,
  initialTotals,
  initialYearlyTrends,
}: TruckPerformanceClientProps) {
  const [year, setYear] = useState<number>(initialYear);
  const [month, setMonth] = useState<number>(initialMonth);
  const [includeSubcon, setIncludeSubcon] = useState<boolean>(false);
  const [trucks, setTrucks] = useState<TruckMonthlySummary[]>(initialTrucks);
  const [totals, setTotals] = useState<FleetTotals>(initialTotals);
  const [yearlyTrends, setYearlyTrends] = useState<YearlyTrendGroup[]>(initialYearlyTrends);
  const [loading, setLoading] = useState<boolean>(false);

  const [search, setSearch] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<"table" | "trend">("table");
  const [page, setPage] = useState<number>(1);

  // Plate # Breakdown Drawer state
  const [drawerOpen, setDrawerOpen] = useState<boolean>(false);
  const [selectedPlate, setSelectedPlate] = useState<string>("");
  const [breakdownLoading, setBreakdownLoading] = useState<boolean>(false);
  const [breakdownData, setBreakdownData] = useState<TruckBreakdownData | null>(null);
  const breakdownReqIdRef = useRef<number>(0);

  // Edit Monthly Break-Even Modal state
  const [editModalOpen, setEditModalOpen] = useState<boolean>(false);
  const [editPlate, setEditPlate] = useState<string>("");
  const [editBreakevenVal, setEditBreakevenVal] = useState<number | string>(0);
  const [savingBreakeven, setSavingBreakeven] = useState<boolean>(false);

  // Expense Category Breakdown Modal state (triggered by clicking Total Expenses KPI card)
  const [expenseModalOpen, setExpenseModalOpen] = useState<boolean>(false);

  const {
    exporting,
    exportFleetXlsx,
    exportFleetPdf,
    exportTruckXlsx,
    exportTruckPdf,
  } = useTruckPerformanceExport();

  const yearOptions = useMemo(() => {
    const startYear = 2024;
    const endYear = Math.max(initialYear + 1, 2027);
    const list: { value: string; label: string }[] = [];
    for (let y = endYear; y >= startYear; y--) {
      list.push({ value: String(y), label: String(y) });
    }
    return list;
  }, [initialYear]);

  const periodLabel = useMemo(() => {
    const mName = MONTHS.find((m) => Number(m.value) === month)?.label ?? String(month);
    return `${mName} ${year}`;
  }, [month, year]);

  const periodSlug = `${year}-${String(month).padStart(2, "0")}`;

  const loadFleet = useCallback(
    async (nextYear: number, nextMonth: number, nextSubcon: boolean) => {
      setLoading(true);
      setPage(1);
      try {
        const res = await getFleetTruckPerformanceAction({
          year: nextYear,
          month: nextMonth,
          includeSubcon: nextSubcon,
        });
        if (res?.data?.success) {
          setTrucks(res.data.data.trucks);
          setTotals(res.data.data.totals);
          setYearlyTrends(res.data.data.yearlyTrends);
        } else {
          notifications.show({
            title: "Error",
            message: res?.data?.error || res?.serverError || "Failed to load data.",
            color: "red",
          });
        }
      } finally {
        setLoading(false);
      }
    },
    []
  );

  const loadTruckBreakdown = useCallback(
    async (plateNumber: string, targetYear: number, targetMonth: number) => {
      const reqId = ++breakdownReqIdRef.current;
      setSelectedPlate(plateNumber);
      setDrawerOpen(true);
      setBreakdownLoading(true);
      setBreakdownData(null);

      try {
        const res = await getTruckBreakdownAction({
          plateNumber,
          year: targetYear,
          month: targetMonth,
        });
        if (reqId !== breakdownReqIdRef.current) return;
        if (res?.data?.success) {
          setBreakdownData(res.data.data);
        } else {
          notifications.show({
            title: "Error",
            message: res?.data?.error || res?.serverError || "Failed to load breakdown.",
            color: "red",
          });
        }
      } finally {
        if (reqId === breakdownReqIdRef.current) {
          setBreakdownLoading(false);
        }
      }
    },
    []
  );

  const handleOpenEditBreakeven = (plateNumber: string, currentTarget: number) => {
    setEditPlate(plateNumber);
    setEditBreakevenVal(currentTarget);
    setEditModalOpen(true);
  };

  const handleSaveBreakeven = async () => {
    if (!editPlate) return;
    const numericVal = Math.max(0, Number(editBreakevenVal) || 0);
    setSavingBreakeven(true);
    try {
      const res = await updateTruckBreakevenAction({
        plateNumber: editPlate,
        monthlyBreakeven: numericVal,
      });
      if (res?.data?.success) {
        notifications.show({
          title: "Break-Even Updated",
          message: `${editPlate} monthly break-even set to ${fmtPeso(numericVal)}.`,
          color: "teal",
          icon: <IconCheck size={14} />,
        });
        setEditModalOpen(false);
        await loadFleet(year, month, includeSubcon);
        if (drawerOpen && selectedPlate === editPlate) {
          await loadTruckBreakdown(editPlate, year, month);
        }
      } else {
        notifications.show({
          title: "Update Failed",
          message: res?.data?.error || res?.serverError || "Failed to save break-even.",
          color: "red",
        });
      }
    } finally {
      setSavingBreakeven(false);
    }
  };

  const filteredTrucks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return trucks.filter((t) => {
      const matchesQuery =
        !q ||
        t.plateNumber.toLowerCase().includes(q) ||
        t.fleetType.toLowerCase().includes(q);
      const matchesStatus = !statusFilter || t.status === (statusFilter as BreakEvenStatus);
      return matchesQuery && matchesStatus;
    });
  }, [trucks, search, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredTrucks.length / FLEET_PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginatedTrucks = useMemo(() => {
    const start = (safePage - 1) * FLEET_PAGE_SIZE;
    return filteredTrucks.slice(start, start + FLEET_PAGE_SIZE);
  }, [filteredTrucks, safePage]);

  const displayedTotals = useMemo(
    () => (search || statusFilter ? summarizeFleet(filteredTrucks) : totals),
    [filteredTrucks, search, statusFilter, totals]
  );

  const fleetExpenseCategories = useMemo(
    () => getExpenseCategoryRows(displayedTotals.expenseBreakdown, false),
    [displayedTotals.expenseBreakdown]
  );

  return (
    <Stack gap="sm" p="md">
      {/* Header Bar */}
      <Group justify="space-between" align="center" wrap="wrap" gap="xs">
        <Group gap={8}>
          <IconReportMoney size={20} color="var(--mantine-color-blue-6)" />
          <Stack gap={0}>
            <Group gap={6}>
              <Text fw={800} size="sm" c="dark">
                Truck Performance &amp; Break-Even
              </Text>
              <Badge size="xs" variant="light" color="blue">
                ADMIN ONLY
              </Badge>
            </Group>
            <Text size="10px" c="dimmed" fw={500}>
              Click any Plate # to inspect per-trip income, expenses, PMS costs, and yearly trends
            </Text>
          </Stack>
        </Group>

        <Group gap={6} wrap="wrap">
          <Select
            size="xs"
            w={125}
            data={MONTHS}
            value={String(month)}
            onChange={(val) => {
              if (!val) return;
              const m = Number(val);
              setMonth(m);
              loadFleet(year, m, includeSubcon);
            }}
            styles={{ input: { fontSize: "11px", fontWeight: 600 } }}
          />
          <Select
            size="xs"
            w={88}
            data={yearOptions}
            value={String(year)}
            onChange={(val) => {
              if (!val) return;
              const y = Number(val);
              setYear(y);
              loadFleet(y, month, includeSubcon);
            }}
            styles={{ input: { fontSize: "11px", fontWeight: 600 } }}
          />

          <Tooltip label="Refresh data" withArrow>
            <ActionIcon
              variant="default"
              size="md"
              loading={loading}
              onClick={() => loadFleet(year, month, includeSubcon)}
            >
              <IconRefresh size={14} />
            </ActionIcon>
          </Tooltip>

          <Menu shadow="md" width={190} position="bottom-end">
            <Menu.Target>
              <Button
                size="xs"
                variant="filled"
                color="blue"
                loading={exporting}
                leftSection={<IconDownload size={13} />}
                styles={{ label: { fontSize: "10px", fontWeight: 700 } }}
              >
                Export Report
              </Button>
            </Menu.Target>
            <Menu.Dropdown>
              <Menu.Label>Fleet Report ({periodLabel})</Menu.Label>
              <Menu.Item
                leftSection={<IconFileSpreadsheet size={14} color="var(--mantine-color-green-6)" />}
                onClick={() =>
                  exportFleetXlsx(
                    filteredTrucks,
                    displayedTotals,
                    yearlyTrends,
                    periodLabel,
                    periodSlug
                  )
                }
              >
                Export Excel (.xlsx)
              </Menu.Item>
              <Menu.Item
                leftSection={<IconFileTypePdf size={14} color="var(--mantine-color-red-6)" />}
                onClick={() =>
                  exportFleetPdf(filteredTrucks, displayedTotals, periodLabel, periodSlug)
                }
              >
                Export PDF (.pdf)
              </Menu.Item>
            </Menu.Dropdown>
          </Menu>
        </Group>
      </Group>

      {/* 4-Card KPI Strip */}
      <SimpleGrid cols={{ base: 2, sm: 4 }} spacing="xs">
        <Paper withBorder p="xs" radius="md" bg="blue.0" style={{ borderColor: "var(--mantine-color-blue-2)" }}>
          <Text size="9px" fw={800} tt="uppercase" lts={0.8} c="blue.7">
            Gross Income ({displayedTotals.totalTrips} trips)
          </Text>
          <Text size="md" fw={900} c="blue.9" mt={2}>
            {fmtPeso(displayedTotals.totalGrossIncome)}
          </Text>
        </Paper>

        <Tooltip label="Click to view expense breakdown by category" withArrow position="bottom">
          <Paper
            withBorder
            p="xs"
            radius="md"
            bg="red.0"
            onClick={() => setExpenseModalOpen(true)}
            style={{
              borderColor: "var(--mantine-color-red-2)",
              cursor: "pointer",
            }}
          >
            <Group justify="space-between" align="center" wrap="nowrap">
              <Text size="9px" fw={800} tt="uppercase" lts={0.8} c="red.7">
                Total Expenses (Trip + PMS)
              </Text>
              <Text size="9px" fw={700} c="red.6" td="underline">
                View Breakdown
              </Text>
            </Group>
            <Text size="md" fw={900} c="red.9" mt={2}>
              {fmtPeso(displayedTotals.totalExpenses)}
            </Text>
            <Text size="9px" c="red.7" fw={600}>
              Trip: {fmtPeso(displayedTotals.totalTripExpenses)} · PMS: {fmtPeso(displayedTotals.totalPmsCost)}
            </Text>
          </Paper>
        </Tooltip>

        <Paper
          withBorder
          p="xs"
          radius="md"
          bg={displayedTotals.totalNetProfit >= 0 ? "teal.0" : "red.0"}
          style={{
            borderColor:
              displayedTotals.totalNetProfit >= 0
                ? "var(--mantine-color-teal-2)"
                : "var(--mantine-color-red-2)",
          }}
        >
          <Text
            size="9px"
            fw={800}
            tt="uppercase"
            lts={0.8}
            c={displayedTotals.totalNetProfit >= 0 ? "teal.7" : "red.7"}
          >
            Net Operating Profit
          </Text>
          <Text
            size="md"
            fw={900}
            c={displayedTotals.totalNetProfit >= 0 ? "teal.9" : "red.9"}
            mt={2}
          >
            {fmtPeso(displayedTotals.totalNetProfit)}
          </Text>
        </Paper>

        <Paper withBorder p="xs" radius="md" bg="indigo.0" style={{ borderColor: "var(--mantine-color-indigo-2)" }}>
          <Text size="9px" fw={800} tt="uppercase" lts={0.8} c="indigo.7">
            Trucks Hitting Break-Even
          </Text>
          <Text size="md" fw={900} c="indigo.9" mt={2}>
            {displayedTotals.trucksHitBreakeven} / {displayedTotals.trucksWithTarget}
          </Text>
          <Text size="9px" c="indigo.7" fw={600}>
            {displayedTotals.truckCount - displayedTotals.trucksWithTarget} truck(s) without target
          </Text>
        </Paper>
      </SimpleGrid>

      {/* Filter & View Switcher Toolbar */}
      <Paper withBorder radius="md" p="xs" bg="white">
        <Group justify="space-between" align="center" wrap="wrap" gap="xs">
          <Group gap="xs" wrap="wrap">
            <TextInput
              size="xs"
              w={230}
              placeholder="Search plate # or fleet type..."
              leftSection={<IconSearch size={13} color="var(--mantine-color-gray-5)" />}
              value={search}
              onChange={(e) => {
                setSearch(e.currentTarget.value);
                setPage(1);
              }}
              styles={{ input: { fontSize: "11px" } }}
            />
            <Select
              size="xs"
              w={150}
              clearable
              placeholder="All Break-Even Status"
              data={[
                { value: "hit", label: "Hit Break-Even" },
                { value: "short", label: "Short" },
                { value: "not_set", label: "Not Set" },
              ]}
              value={statusFilter}
              onChange={(val) => {
                setStatusFilter(val);
                setPage(1);
              }}
              styles={{ input: { fontSize: "11px" } }}
            />
            <Switch
              size="xs"
              label={
                <Text size="11px" fw={600} c="gray.7">
                  Include Subcon
                </Text>
              }
              checked={includeSubcon}
              onChange={(e) => {
                const next = e.currentTarget.checked;
                setIncludeSubcon(next);
                loadFleet(year, month, next);
              }}
            />
          </Group>

          <SegmentedControl
            size="xs"
            value={viewMode}
            onChange={(val) => setViewMode(val as "table" | "trend")}
            data={[
              {
                value: "table",
                label: (
                  <Group gap={5} wrap="nowrap">
                    <IconTable size={12} />
                    <span>Fleet Table</span>
                  </Group>
                ),
              },
              {
                value: "trend",
                label: (
                  <Group gap={5} wrap="nowrap">
                    <IconChartLine size={12} />
                    <span>Monthly Trends</span>
                  </Group>
                ),
              },
            ]}
            styles={{ label: { fontSize: "10px", fontWeight: 700 } }}
          />
        </Group>
      </Paper>

      {/* Main Content: Fleet Table or Stacked Yearly Monthly Trends */}
      {loading ? (
        <Paper withBorder radius="md" p="xl" bg="white">
          <Center h={220}>
            <Stack align="center" gap="xs">
              <Loader size="sm" />
              <Text size="xs" c="dimmed">
                Calculating truck performance for {periodLabel}...
              </Text>
            </Stack>
          </Center>
        </Paper>
      ) : viewMode === "trend" ? (
        <TruckYearlyTrendsStack
          yearlyTrends={yearlyTrends}
          height={290}
          titlePrefix="Fleet Monthly Performance"
        />
      ) : (
        <Paper withBorder radius="md" bg="white" style={{ overflow: "hidden" }}>
          {filteredTrucks.length === 0 ? (
            <Center py="xl">
              <Text size="xs" c="dimmed">
                No trucks match the selected filters.
              </Text>
            </Center>
          ) : (
            <>
              <ScrollArea type="hover" scrollbarSize={5} offsetScrollbars="x">
                <Table striped highlightOnHover verticalSpacing="xs">
                  <Table.Thead>
                    <Table.Tr>
                      <Table.Th style={headerCellStyle}>Plate #</Table.Th>
                      <Table.Th style={headerCellStyle}>Fleet</Table.Th>
                      <Table.Th style={{ ...headerCellStyle, textAlign: "center" }}>Trips</Table.Th>
                      <Table.Th style={{ ...headerCellStyle, textAlign: "right" }}>Gross Income</Table.Th>
                      <Table.Th style={{ ...headerCellStyle, textAlign: "right" }}>Trip Exp.</Table.Th>
                      <Table.Th style={{ ...headerCellStyle, textAlign: "right" }}>PMS Cost</Table.Th>
                      <Table.Th style={{ ...headerCellStyle, textAlign: "right" }}>Net Profit</Table.Th>
                      <Table.Th style={{ ...headerCellStyle, textAlign: "right" }}>Break-Even Target</Table.Th>
                      <Table.Th style={{ ...headerCellStyle, minWidth: 165 }}>Progress &amp; Status</Table.Th>
                    </Table.Tr>
                  </Table.Thead>
                  <Table.Tbody>
                    {paginatedTrucks.map((t) => (
                      <Table.Tr key={t.plateNumber}>
                        <Table.Td style={cellStyle}>
                          <Tooltip label="View monthly & per-trip breakdown" withArrow position="right">
                            <UnstyledButton
                              onClick={() => loadTruckBreakdown(t.plateNumber, year, month)}
                            >
                              <Group gap={6} wrap="nowrap">
                                <Text
                                  size="11px"
                                  fw={800}
                                  c="blue.7"
                                  style={{ textDecoration: "underline", cursor: "pointer" }}
                                >
                                  {t.plateNumber}
                                </Text>
                                {t.isSubcon && (
                                  <Badge size="xs" variant="light" color="grape">
                                    SUB
                                  </Badge>
                                )}
                              </Group>
                            </UnstyledButton>
                          </Tooltip>
                        </Table.Td>
                        <Table.Td style={{ ...cellStyle, color: "var(--mantine-color-gray-7)" }}>
                          {t.fleetType}
                        </Table.Td>
                        <Table.Td style={{ ...cellStyle, textAlign: "center" }}>
                          <Tooltip
                            label={
                              t.tripCount > 0
                                ? `View ${t.tripCount} trip${t.tripCount === 1 ? "" : "s"} for ${t.plateNumber}`
                                : `No trips for ${t.plateNumber}`
                            }
                            withArrow
                          >
                            <Badge
                              size="sm"
                              radius="sm"
                              variant="light"
                              color={t.tripCount > 0 ? "blue" : "gray"}
                              onClick={() => loadTruckBreakdown(t.plateNumber, year, month)}
                              styles={{
                                root: {
                                  cursor: "pointer",
                                  border:
                                    t.tripCount > 0
                                      ? "1px solid var(--mantine-color-blue-3)"
                                      : "1px solid var(--mantine-color-gray-3)",
                                  minWidth: 66,
                                  textTransform: "none",
                                },
                                label: {
                                  fontSize: "11px",
                                  fontWeight: 800,
                                  fontVariantNumeric: "tabular-nums",
                                  color:
                                    t.tripCount > 0
                                      ? "var(--mantine-color-blue-9)"
                                      : "var(--mantine-color-gray-6)",
                                },
                              }}
                            >
                              {t.tripCount} {t.tripCount === 1 ? "trip" : "trips"}
                            </Badge>
                          </Tooltip>
                        </Table.Td>
                        <Table.Td style={{ ...cellStyle, textAlign: "right" }}>
                          {fmtPeso(t.grossIncome)}
                        </Table.Td>
                        <Table.Td
                          style={{
                            ...cellStyle,
                            textAlign: "right",
                            color: "var(--mantine-color-red-7)",
                          }}
                        >
                          {fmtPeso(t.tripExpensesTotal)}
                        </Table.Td>
                        <Table.Td
                          style={{
                            ...cellStyle,
                            textAlign: "right",
                            color:
                              t.pmsCost > 0
                                ? "var(--mantine-color-orange-7)"
                                : "var(--mantine-color-gray-5)",
                          }}
                        >
                          {fmtPeso(t.pmsCost)}
                        </Table.Td>
                        <Table.Td
                          style={{
                            ...cellStyle,
                            textAlign: "right",
                            fontWeight: 800,
                            color:
                              t.netProfit < 0
                                ? "var(--mantine-color-red-7)"
                                : "var(--mantine-color-teal-8)",
                          }}
                        >
                          {fmtPeso(t.netProfit)}
                        </Table.Td>
                        <Table.Td style={{ ...cellStyle, textAlign: "right" }}>
                          <Group justify="flex-end" gap={4} wrap="nowrap">
                            <Text
                              size="11px"
                              fw={t.breakevenTarget > 0 ? 700 : 500}
                              c={t.breakevenTarget > 0 ? "dark" : "dimmed"}
                            >
                              {t.breakevenTarget > 0 ? fmtPeso(t.breakevenTarget) : "Not set"}
                            </Text>
                            <Tooltip label="Edit monthly break-even" withArrow>
                              <ActionIcon
                                size="xs"
                                variant="subtle"
                                color="blue"
                                onClick={() =>
                                  handleOpenEditBreakeven(t.plateNumber, t.breakevenTarget)
                                }
                              >
                                <IconPencil size={12} />
                              </ActionIcon>
                            </Tooltip>
                          </Group>
                        </Table.Td>
                        <Table.Td style={cellStyle}>
                          {t.status === "not_set" ? (
                            <Button
                              size="compact-xs"
                              variant="subtle"
                              color="gray"
                              styles={{ label: { fontSize: "10px" } }}
                              onClick={() =>
                                handleOpenEditBreakeven(t.plateNumber, t.breakevenTarget)
                              }
                            >
                              + Set Target
                            </Button>
                          ) : (
                            <Stack gap={3}>
                              <Group justify="space-between" gap={4} wrap="nowrap">
                                <Tooltip
                                  label={
                                    t.status === "hit"
                                      ? `+${fmtPeso(t.variance)} above break-even`
                                      : `${fmtPeso(Math.abs(t.variance))} short of break-even`
                                  }
                                  withArrow
                                >
                                  <Badge
                                    size="xs"
                                    variant="light"
                                    color={t.status === "hit" ? "teal" : "red"}
                                  >
                                    {t.status === "hit"
                                      ? t.beyondPct > 0
                                        ? `Hit (+${t.beyondPct.toFixed(1)}%)`
                                        : "Hit"
                                      : `${fmtPeso(Math.abs(t.variance))} short`}
                                  </Badge>
                                </Tooltip>
                                <Text
                                  size="10px"
                                  fw={700}
                                  c={t.status === "hit" ? "teal.7" : "dimmed"}
                                >
                                  {Math.round(t.progressPct)}%
                                </Text>
                              </Group>
                              <Progress
                                size="xs"
                                radius="xl"
                                value={Math.min(100, t.progressPct)}
                                color={t.status === "hit" ? "teal" : "orange"}
                              />
                            </Stack>
                          )}
                        </Table.Td>
                      </Table.Tr>
                    ))}
                  </Table.Tbody>
                </Table>
              </ScrollArea>

              {/* Pagination Footer */}
              <Group
                justify="space-between"
                align="center"
                px="sm"
                py="xs"
                style={{ borderTop: "1px solid var(--mantine-color-gray-2)" }}
              >
                <Text size="10px" c="dimmed" fw={600}>
                  Showing {(safePage - 1) * FLEET_PAGE_SIZE + 1}–
                  {Math.min(safePage * FLEET_PAGE_SIZE, filteredTrucks.length)} of{" "}
                  {filteredTrucks.length} trucks
                </Text>
                {totalPages > 1 && (
                  <Pagination
                    size="xs"
                    value={safePage}
                    onChange={setPage}
                    total={totalPages}
                  />
                )}
              </Group>
            </>
          )}
        </Paper>
      )}

      {/* Per-Truck Breakdown Drawer */}
      <TruckBreakdownDrawer
        opened={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        plateNumber={selectedPlate}
        periodLabel={periodLabel}
        loading={breakdownLoading}
        data={breakdownData}
        exporting={exporting}
        onEditBreakeven={handleOpenEditBreakeven}
        onExportXlsx={(d) => exportTruckXlsx(d, periodLabel, periodSlug)}
        onExportPdf={(d) => exportTruckPdf(d, periodLabel, periodSlug)}
      />

      {/* Expense Breakdown by Category Modal (Simple Table for Selected Month) */}
      <Modal
        opened={expenseModalOpen}
        onClose={() => setExpenseModalOpen(false)}
        title={
          <Group gap={8}>
            <IconReportMoney size={16} color="var(--mantine-color-red-7)" />
            <Text fw={800} size="sm">
              Total Expenses Breakdown — {periodLabel}
            </Text>
          </Group>
        }
        centered
        size="md"
        radius="md"
      >
        <Stack gap="sm">
          {fleetExpenseCategories.length === 0 ? (
            <Center py="lg">
              <Text size="xs" c="dimmed">
                No expenses recorded for {periodLabel}.
              </Text>
            </Center>
          ) : (
            <Table striped highlightOnHover withTableBorder withColumnBorders>
              <Table.Thead>
                <Table.Tr>
                  <Table.Th style={{ fontSize: "10px", backgroundColor: "#b91c1c", color: "#fff" }}>
                    Category
                  </Table.Th>
                  <Table.Th style={{ fontSize: "10px", backgroundColor: "#b91c1c", color: "#fff", textAlign: "right" }}>
                    Amount
                  </Table.Th>
                  <Table.Th style={{ fontSize: "10px", backgroundColor: "#b91c1c", color: "#fff", textAlign: "right" }}>
                    % Share
                  </Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {fleetExpenseCategories.map((cat) => {
                  const pct =
                    displayedTotals.totalExpenses > 0
                      ? ((cat.amount / displayedTotals.totalExpenses) * 100).toFixed(1)
                      : "0.0";
                  return (
                    <Table.Tr key={cat.key}>
                      <Table.Td style={{ fontSize: "11px", fontWeight: 600 }}>
                        {cat.label}
                      </Table.Td>
                      <Table.Td
                        style={{
                          fontSize: "11px",
                          fontWeight: 700,
                          textAlign: "right",
                          backgroundColor: "#fef2f2",
                          color: "var(--mantine-color-red-8)",
                        }}
                      >
                        {fmtPeso(cat.amount)}
                      </Table.Td>
                      <Table.Td style={{ fontSize: "11px", textAlign: "right", color: "var(--mantine-color-dimmed)" }}>
                        {pct}%
                      </Table.Td>
                    </Table.Tr>
                  );
                })}
                <Table.Tr style={{ backgroundColor: "#fee2e2" }}>
                  <Table.Td style={{ fontSize: "11px", fontWeight: 900, color: "#7f1d1d" }}>
                    TOTAL EXPENSES ({displayedTotals.totalTrips} trips)
                  </Table.Td>
                  <Table.Td style={{ fontSize: "11px", fontWeight: 900, textAlign: "right", color: "#7f1d1d" }}>
                    {fmtPeso(displayedTotals.totalExpenses)}
                  </Table.Td>
                  <Table.Td style={{ fontSize: "11px", fontWeight: 800, textAlign: "right", color: "#7f1d1d" }}>
                    100.0%
                  </Table.Td>
                </Table.Tr>
              </Table.Tbody>
            </Table>
          )}
        </Stack>
      </Modal>

      {/* Edit Monthly Break-Even Modal (zIndex > Drawer so it works when opened from inside Drawer) */}
      <Modal
        opened={editModalOpen}
        onClose={() => setEditModalOpen(false)}
        title={
          <Group gap={8}>
            <IconPencil size={16} color="var(--mantine-color-blue-6)" />
            <Text fw={800} size="sm">
              Set Monthly Break-Even — {editPlate}
            </Text>
          </Group>
        }
        centered
        size="sm"
        radius="md"
        zIndex={1100}
      >
        <Stack gap="sm">
          <Text size="xs" c="dimmed">
            Enter the monthly break-even target amount for{" "}
            <Text span fw={700} c="dark">
              {editPlate}
            </Text>
            . Set to 0 to clear the target.
          </Text>
          <NumberInput
            label="Monthly Break-Even Target (₱)"
            placeholder="e.g. 100,000"
            prefix="₱"
            thousandSeparator=","
            decimalScale={2}
            min={0}
            value={editBreakevenVal}
            onChange={setEditBreakevenVal}
            size="sm"
          />
          <Group justify="flex-end" gap="xs" mt="xs">
            <Button
              size="xs"
              variant="default"
              onClick={() => setEditModalOpen(false)}
              disabled={savingBreakeven}
            >
              Cancel
            </Button>
            <Button
              size="xs"
              color="blue"
              loading={savingBreakeven}
              onClick={handleSaveBreakeven}
            >
              Save Target
            </Button>
          </Group>
        </Stack>
      </Modal>
    </Stack>
  );
}
