"use client";

import React, { useMemo, useState } from "react";
import {
  Badge,
  Box,
  Button,
  Center,
  Divider,
  Drawer,
  Group,
  Loader,
  Pagination,
  Paper,
  RingProgress,
  ScrollArea,
  SimpleGrid,
  Stack,
  Table,
  Text,
  Tooltip,
} from "@mantine/core";
import {
  IconFileSpreadsheet,
  IconFileTypePdf,
  IconInfoCircle,
  IconPencil,
  IconTools,
  IconTruck,
} from "@tabler/icons-react";
import {
  getExpenseCategoryRows,
  type TruckBreakdownData,
} from "@/lib/utils/truckPerformance";
import { TruckYearlyTrendsStack } from "./TruckPerformanceChart";

const TRIPS_PAGE_SIZE = 10;

const fmtPeso = (val: number) =>
  `${val < 0 ? "-" : ""}₱${Math.abs(val).toLocaleString("en-PH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const thStyle: React.CSSProperties = {
  fontSize: "9px",
  color: "#fff",
  padding: "6px 6px",
  whiteSpace: "nowrap",
};

const tdStyle: React.CSSProperties = {
  fontSize: "10px",
  padding: "5px 6px",
};

interface TruckBreakdownDrawerProps {
  opened: boolean;
  onClose: () => void;
  plateNumber: string;
  periodLabel: string;
  loading: boolean;
  data: TruckBreakdownData | null;
  exporting: boolean;
  onEditBreakeven?: (plateNumber: string, currentTarget: number) => void;
  onExportXlsx: (data: TruckBreakdownData) => void;
  onExportPdf: (data: TruckBreakdownData) => void;
}

export function TruckBreakdownDrawer({
  opened,
  onClose,
  plateNumber,
  periodLabel,
  loading,
  data,
  exporting,
  onEditBreakeven,
  onExportXlsx,
  onExportPdf,
}: TruckBreakdownDrawerProps) {
  const [tripPage, setTripPage] = useState(1);

  const summary = data?.summary;
  const trips = useMemo(() => data?.trips ?? [], [data?.trips]);
  const pmsLogs = data?.pmsLogs ?? [];
  const yearlyTrends = data?.yearlyTrends ?? [];

  const totalPages = Math.max(1, Math.ceil(trips.length / TRIPS_PAGE_SIZE));
  const safePage = Math.min(tripPage, totalPages);
  const paginatedTrips = useMemo(() => {
    const start = (safePage - 1) * TRIPS_PAGE_SIZE;
    return trips.slice(start, start + TRIPS_PAGE_SIZE);
  }, [trips, safePage]);

  const ringColor =
    summary?.status === "hit"
      ? "teal"
      : summary?.status === "short"
        ? "orange"
        : "gray";

  return (
    <Drawer
      opened={opened}
      onClose={() => {
        setTripPage(1);
        onClose();
      }}
      position="right"
      size="min(1120px, 96vw)"
      styles={{ title: { width: "100%" } }}
      title={
        <Group justify="space-between" align="center" w="100%" pr="xs" wrap="wrap" gap="xs">
          <Group gap={8}>
            <IconTruck size={18} color="var(--mantine-color-blue-6)" />
            <Text fw={800} size="sm">
              {plateNumber}
            </Text>
            {summary && (
              <Badge size="xs" variant="light" color={summary.isSubcon ? "grape" : "blue"}>
                {summary.isSubcon ? `SUBCON · ${summary.fleetType}` : summary.fleetType}
              </Badge>
            )}
            <Text size="xs" c="dimmed" fw={600}>
              · {periodLabel}
            </Text>
          </Group>

          {data && (
            <Group gap={6}>
              {onEditBreakeven && (
                <Button
                  size="xs"
                  variant="light"
                  color="orange"
                  leftSection={<IconPencil size={12} />}
                  styles={{ label: { fontSize: "10px", fontWeight: 700 } }}
                  onClick={() =>
                    onEditBreakeven(data.summary.plateNumber, data.summary.breakevenTarget)
                  }
                >
                  Set Break-Even
                </Button>
              )}
              <Button
                size="xs"
                variant="light"
                color="green"
                loading={exporting}
                leftSection={<IconFileSpreadsheet size={13} />}
                styles={{ label: { fontSize: "10px", fontWeight: 700 } }}
                onClick={() => onExportXlsx(data)}
              >
                Excel
              </Button>
              <Button
                size="xs"
                variant="light"
                color="red"
                loading={exporting}
                leftSection={<IconFileTypePdf size={13} />}
                styles={{ label: { fontSize: "10px", fontWeight: 700 } }}
                onClick={() => onExportPdf(data)}
              >
                PDF
              </Button>
            </Group>
          )}
        </Group>
      }
    >
      {loading ? (
        <Center h={280}>
          <Stack align="center" gap="xs">
            <Loader size="sm" />
            <Text size="xs" c="dimmed">
              Loading performance breakdown for {plateNumber}...
            </Text>
          </Stack>
        </Center>
      ) : !data || !summary ? (
        <Center h={200}>
          <Text size="xs" c="dimmed">
            No performance data available for this truck.
          </Text>
        </Center>
      ) : (
        <Stack gap="md">
          {/* Break-Even + Monthly P&L Side by Side */}
          <SimpleGrid cols={{ base: 1, md: 2 }} spacing="sm">
            {/* Break-Even Meter Card */}
            <Paper withBorder radius="md" p="md" bg="gray.0">
              <Group justify="space-between" align="center" wrap="nowrap">
                <Stack gap={4} style={{ flex: 1 }}>
                  <Group gap={6}>
                    <Text size="10px" fw={800} tt="uppercase" lts={0.8} c="dimmed">
                      Monthly Break-Even Status
                    </Text>
                    <Badge
                      size="xs"
                      variant="filled"
                      color={
                        summary.status === "hit"
                          ? "teal"
                          : summary.status === "short"
                            ? "red"
                            : "gray"
                      }
                    >
                      {summary.status === "hit"
                        ? summary.beyondPct > 0
                          ? `HIT (+${summary.beyondPct.toFixed(1)}%)`
                          : "HIT"
                        : summary.status === "short"
                          ? "SHORT"
                          : "NOT SET"}
                    </Badge>
                  </Group>

                  <Text size="lg" fw={900} c={summary.netProfit >= 0 ? "teal.8" : "red.7"}>
                    {fmtPeso(summary.netProfit)}
                  </Text>
                  <Text size="11px" c="dimmed" fw={600}>
                    Target:{" "}
                    <Text span fw={800} c="dark">
                      {summary.breakevenTarget > 0
                        ? fmtPeso(summary.breakevenTarget)
                        : "Not set yet"}
                    </Text>
                  </Text>

                  {summary.breakevenTarget > 0 && (
                    <Text
                      size="11px"
                      fw={700}
                      c={summary.variance >= 0 ? "teal.7" : "red.7"}
                    >
                      {summary.variance >= 0
                        ? `+${fmtPeso(summary.variance)}${summary.beyondPct > 0 ? ` (+${summary.beyondPct.toFixed(1)}%)` : ""} above break-even`
                        : `${fmtPeso(Math.abs(summary.variance))} to reach break-even`}
                    </Text>
                  )}

                  <Divider my={4} />

                  <Group gap="md">
                    <Box>
                      <Text size="9px" fw={700} tt="uppercase" c="dimmed">
                        Trips
                      </Text>
                      <Text size="xs" fw={800}>
                        {summary.tripCount}
                      </Text>
                    </Box>
                    <Box>
                      <Text size="9px" fw={700} tt="uppercase" c="dimmed">
                        Avg Net / Trip
                      </Text>
                      <Text
                        size="xs"
                        fw={800}
                        c={summary.avgNetPerTrip >= 0 ? "teal.7" : "red.7"}
                      >
                        {fmtPeso(summary.avgNetPerTrip)}
                      </Text>
                    </Box>
                    {summary.estTripsToBreakeven !== null && (
                      <Box>
                        <Text size="9px" fw={700} tt="uppercase" c="dimmed">
                          Est. Trips Needed
                        </Text>
                        <Text size="xs" fw={800} c="orange.8">
                          ~{summary.estTripsToBreakeven} more
                        </Text>
                      </Box>
                    )}
                  </Group>
                </Stack>

                <RingProgress
                  size={86}
                  thickness={8}
                  roundCaps
                  sections={[
                    {
                      value: summary.breakevenTarget > 0 ? Math.min(100, summary.progressPct) : 0,
                      color: ringColor,
                    },
                  ]}
                  label={
                    <Text ta="center" size="xs" fw={900} c={ringColor}>
                      {summary.breakevenTarget > 0
                        ? `${Math.round(summary.progressPct)}%`
                        : "—"}
                    </Text>
                  }
                />
              </Group>
            </Paper>

            {/* Monthly P&L Summary Card */}
            <Paper withBorder radius="md" p="md">
              <Text size="10px" fw={800} tt="uppercase" lts={0.8} c="dimmed" mb={8}>
                Monthly Income &amp; Expense Breakdown
              </Text>
              <Stack gap={6}>
                <Group justify="space-between">
                  <Text size="xs" fw={700} c="gray.8">
                    Gross Income ({summary.tripCount} trips)
                  </Text>
                  <Text size="xs" fw={800} c="blue.8">
                    {fmtPeso(summary.grossIncome)}
                  </Text>
                </Group>

                {getExpenseCategoryRows(summary.expenseBreakdown, !summary.isSubcon).map((row) => (
                  <Group key={row.key} justify="space-between">
                    <Group gap={4}>
                      <Text size="xs" c="gray.7">
                        Less: {row.label}
                      </Text>
                      {row.key === "otherMisc" && (
                        <Tooltip
                          label={
                            summary.cashAdvancesExcluded > 0
                              ? `Excludes ${fmtPeso(summary.cashAdvancesExcluded)} in Cash Advances (deducted from crew payroll) to avoid double-counting.`
                              : "Excludes Cash Advances to avoid double-counting crew rates."
                          }
                          withArrow
                          multiline
                          w={240}
                        >
                          <IconInfoCircle
                            size={12}
                            color="var(--mantine-color-gray-5)"
                            style={{ cursor: "help" }}
                          />
                        </Tooltip>
                      )}
                    </Group>
                    <Text size="xs" fw={600} c="red.7">
                      -{fmtPeso(row.amount)}
                    </Text>
                  </Group>
                ))}

                <Paper
                  withBorder
                  radius="sm"
                  px={8}
                  py={5}
                  bg="red.0"
                  style={{ borderColor: "var(--mantine-color-red-2)" }}
                >
                  <Group justify="space-between">
                    <Text size="xs" fw={800} c="red.9">
                      Total Expenses
                    </Text>
                    <Text size="xs" fw={900} c="red.9">
                      -{fmtPeso(summary.totalExpenses)}
                    </Text>
                  </Group>
                </Paper>

                <Divider my={2} />

                <Group justify="space-between">
                  <Text size="xs" fw={900} tt="uppercase" c="dark">
                    Net Operating Profit
                  </Text>
                  <Text
                    size="sm"
                    fw={900}
                    c={summary.netProfit >= 0 ? "teal.8" : "red.7"}
                  >
                    {fmtPeso(summary.netProfit)}
                  </Text>
                </Group>
              </Stack>
            </Paper>
          </SimpleGrid>

          {/* Yearly Stacked Monthly Trend Graphs (Newest Year on Top, Previous Below) */}
          <TruckYearlyTrendsStack
            yearlyTrends={yearlyTrends}
            breakevenTarget={summary.breakevenTarget}
            height={200}
            titlePrefix={`${summary.plateNumber} Monthly Trend`}
          />

          {/* Per-Trip Breakdown Table */}
          <Paper withBorder radius="md" p="sm">
            <Group justify="space-between" mb="xs" wrap="wrap" gap="xs">
              <Text size="11px" fw={800} tt="uppercase" lts={0.6} c="gray.7">
                Per-Trip Breakdown ({trips.length})
              </Text>
              {summary.cashAdvancesExcluded > 0 && (
                <Text size="10px" c="dimmed">
                  Cash Advances excluded from expenses: {fmtPeso(summary.cashAdvancesExcluded)}
                </Text>
              )}
            </Group>

            {trips.length === 0 ? (
              <Center py="lg">
                <Text size="xs" c="dimmed">
                  No trips recorded for {summary.plateNumber} in {periodLabel}.
                </Text>
              </Center>
            ) : (
              <Stack gap="xs">
                <ScrollArea type="hover" scrollbarSize={5} offsetScrollbars="x">
                  <Table striped highlightOnHover withTableBorder withColumnBorders>
                    <Table.Thead bg="blue.6">
                      <Table.Tr>
                        <Table.Th style={thStyle}>Date</Table.Th>
                        <Table.Th style={thStyle}>Client</Table.Th>
                        <Table.Th style={thStyle}>Route</Table.Th>
                        <Table.Th style={thStyle}>DR / Booking #</Table.Th>
                        <Table.Th style={{ ...thStyle, textAlign: "right" }}>Income</Table.Th>
                        {!summary.isSubcon && (
                          <>
                            <Table.Th style={{ ...thStyle, textAlign: "right", backgroundColor: "#b91c1c" }}>Driver</Table.Th>
                            <Table.Th style={{ ...thStyle, textAlign: "right", backgroundColor: "#b91c1c" }}>Helper</Table.Th>
                            <Table.Th style={{ ...thStyle, textAlign: "right", backgroundColor: "#b91c1c" }}>Diesel</Table.Th>
                            <Table.Th style={{ ...thStyle, textAlign: "right", backgroundColor: "#b91c1c" }}>Toll/RFID</Table.Th>
                            <Table.Th style={{ ...thStyle, textAlign: "right", backgroundColor: "#b91c1c" }}>Other Exp.</Table.Th>
                          </>
                        )}
                        <Table.Th style={{ ...thStyle, textAlign: "right", backgroundColor: "#991b1b" }}>Total Exp.</Table.Th>
                        <Table.Th style={{ ...thStyle, textAlign: "right" }}>Net Profit</Table.Th>
                      </Table.Tr>
                    </Table.Thead>
                    <Table.Tbody>
                      {paginatedTrips.map((tr) => (
                        <Table.Tr
                          key={tr.id}
                          bg={tr.netProfit < 0 ? "red.0" : undefined}
                        >
                          <Table.Td style={{ ...tdStyle, whiteSpace: "nowrap" }}>
                            {tr.pickupDate}
                          </Table.Td>
                          <Table.Td style={{ ...tdStyle, fontWeight: 700, maxWidth: 130 }}>
                            {tr.clientName}
                          </Table.Td>
                          <Table.Td style={{ ...tdStyle, maxWidth: 160 }}>
                            {tr.ruta}
                          </Table.Td>
                          <Table.Td style={{ ...tdStyle, whiteSpace: "nowrap" }}>
                            {tr.bookingDRNo || "—"}
                          </Table.Td>
                          <Table.Td style={{ ...tdStyle, textAlign: "right", whiteSpace: "nowrap" }}>
                            {fmtPeso(tr.grossIncome)}
                          </Table.Td>
                          {!summary.isSubcon && (
                            <>
                              <Table.Td style={{ ...tdStyle, textAlign: "right", whiteSpace: "nowrap", backgroundColor: "#fef2f2", color: "#991b1b" }}>
                                {fmtPeso(tr.driverSalary)}
                              </Table.Td>
                              <Table.Td style={{ ...tdStyle, textAlign: "right", whiteSpace: "nowrap", backgroundColor: "#fef2f2", color: "#991b1b" }}>
                                {fmtPeso(tr.helperSalary)}
                              </Table.Td>
                              <Table.Td style={{ ...tdStyle, textAlign: "right", whiteSpace: "nowrap", backgroundColor: "#fef2f2", color: "#991b1b" }}>
                                {fmtPeso(tr.diesel)}
                              </Table.Td>
                              <Table.Td style={{ ...tdStyle, textAlign: "right", whiteSpace: "nowrap", backgroundColor: "#fef2f2", color: "#991b1b" }}>
                                {fmtPeso(tr.rfidLoad + tr.tollFee)}
                              </Table.Td>
                              <Table.Td style={{ ...tdStyle, textAlign: "right", whiteSpace: "nowrap", backgroundColor: "#fef2f2", color: "#991b1b" }}>
                                {fmtPeso(
                                  tr.totalExpense -
                                    tr.driverSalary -
                                    tr.helperSalary -
                                    tr.diesel -
                                    tr.rfidLoad -
                                    tr.tollFee
                                )}
                              </Table.Td>
                            </>
                          )}
                          <Table.Td
                            style={{
                              ...tdStyle,
                              textAlign: "right",
                              whiteSpace: "nowrap",
                              fontWeight: 700,
                              backgroundColor: "#fee2e2",
                              color: "var(--mantine-color-red-8)",
                            }}
                          >
                            {fmtPeso(tr.totalExpense)}
                          </Table.Td>
                          <Table.Td
                            style={{
                              ...tdStyle,
                              fontWeight: 800,
                              textAlign: "right",
                              whiteSpace: "nowrap",
                              color:
                                tr.netProfit < 0
                                  ? "var(--mantine-color-red-7)"
                                  : "var(--mantine-color-teal-8)",
                            }}
                          >
                            {fmtPeso(tr.netProfit)}
                          </Table.Td>
                        </Table.Tr>
                      ))}
                      <Table.Tr bg="blue.0">
                        <Table.Td colSpan={4} style={{ ...tdStyle, fontWeight: 800 }}>
                          TRIPS SUBTOTAL ({trips.length} trips)
                        </Table.Td>
                        <Table.Td style={{ ...tdStyle, fontWeight: 800, textAlign: "right", whiteSpace: "nowrap" }}>
                          {fmtPeso(summary.grossIncome)}
                        </Table.Td>
                        {!summary.isSubcon && (
                          <>
                            <Table.Td style={{ ...tdStyle, fontWeight: 800, textAlign: "right", whiteSpace: "nowrap", backgroundColor: "#fee2e2", color: "#991b1b" }}>
                              {fmtPeso(summary.expenseBreakdown.driverSalary)}
                            </Table.Td>
                            <Table.Td style={{ ...tdStyle, fontWeight: 800, textAlign: "right", whiteSpace: "nowrap", backgroundColor: "#fee2e2", color: "#991b1b" }}>
                              {fmtPeso(summary.expenseBreakdown.helperSalary)}
                            </Table.Td>
                            <Table.Td style={{ ...tdStyle, fontWeight: 800, textAlign: "right", whiteSpace: "nowrap", backgroundColor: "#fee2e2", color: "#991b1b" }}>
                              {fmtPeso(summary.expenseBreakdown.diesel)}
                            </Table.Td>
                            <Table.Td style={{ ...tdStyle, fontWeight: 800, textAlign: "right", whiteSpace: "nowrap", backgroundColor: "#fee2e2", color: "#991b1b" }}>
                              {fmtPeso(summary.expenseBreakdown.rfidLoad + summary.expenseBreakdown.tollFee)}
                            </Table.Td>
                            <Table.Td style={{ ...tdStyle, fontWeight: 800, textAlign: "right", whiteSpace: "nowrap", backgroundColor: "#fee2e2", color: "#991b1b" }}>
                              {fmtPeso(
                                summary.tripExpensesTotal -
                                  summary.expenseBreakdown.driverSalary -
                                  summary.expenseBreakdown.helperSalary -
                                  summary.expenseBreakdown.diesel -
                                  summary.expenseBreakdown.rfidLoad -
                                  summary.expenseBreakdown.tollFee
                              )}
                            </Table.Td>
                          </>
                        )}
                        <Table.Td
                          style={{
                            ...tdStyle,
                            fontWeight: 900,
                            textAlign: "right",
                            whiteSpace: "nowrap",
                            backgroundColor: "#fecaca",
                            color: "#7f1d1d",
                          }}
                        >
                          {fmtPeso(summary.tripExpensesTotal)}
                        </Table.Td>
                        <Table.Td style={{ ...tdStyle, fontWeight: 900, textAlign: "right", whiteSpace: "nowrap", color: "var(--mantine-color-blue-9)" }}>
                          {fmtPeso(summary.grossIncome - summary.tripExpensesTotal)}
                        </Table.Td>
                      </Table.Tr>
                    </Table.Tbody>
                  </Table>
                </ScrollArea>

                {totalPages > 1 && (
                  <Group justify="space-between" align="center" pt={4}>
                    <Text size="10px" c="dimmed" fw={600}>
                      Showing {(safePage - 1) * TRIPS_PAGE_SIZE + 1}–
                      {Math.min(safePage * TRIPS_PAGE_SIZE, trips.length)} of {trips.length} trips
                    </Text>
                    <Pagination
                      size="xs"
                      value={safePage}
                      onChange={setTripPage}
                      total={totalPages}
                    />
                  </Group>
                )}
              </Stack>
            )}
          </Paper>

          {/* PMS Logs for this month (only shown if any exist) */}
          {pmsLogs.length > 0 && (
            <Paper withBorder radius="md" p="sm">
              <Group gap={6} mb="xs">
                <IconTools size={14} color="var(--mantine-color-orange-6)" />
                <Text size="11px" fw={800} tt="uppercase" lts={0.6} c="gray.7">
                  PMS / Maintenance Logs ({pmsLogs.length})
                </Text>
              </Group>
              <Table striped withTableBorder withColumnBorders>
                <Table.Thead bg="gray.1">
                  <Table.Tr>
                    <Table.Th style={{ fontSize: "9px" }}>Date</Table.Th>
                    <Table.Th style={{ fontSize: "9px" }}>Service Type</Table.Th>
                    <Table.Th style={{ fontSize: "9px" }}>Odometer</Table.Th>
                    <Table.Th style={{ fontSize: "9px" }}>Performed By</Table.Th>
                    <Table.Th style={{ fontSize: "9px", textAlign: "right" }}>Cost</Table.Th>
                  </Table.Tr>
                </Table.Thead>
                <Table.Tbody>
                  {pmsLogs.map((log) => (
                    <Table.Tr key={log.id}>
                      <Table.Td style={{ fontSize: "10px" }}>{log.pmsDate}</Table.Td>
                      <Table.Td style={{ fontSize: "10px", fontWeight: 700 }}>{log.serviceType}</Table.Td>
                      <Table.Td style={{ fontSize: "10px" }}>{log.pmsOdo.toLocaleString()} km</Table.Td>
                      <Table.Td style={{ fontSize: "10px" }}>{log.performedBy || "—"}</Table.Td>
                      <Table.Td style={{ fontSize: "10px", fontWeight: 700, textAlign: "right", color: "var(--mantine-color-red-7)" }}>
                        {fmtPeso(log.cost)}
                      </Table.Td>
                    </Table.Tr>
                  ))}
                </Table.Tbody>
              </Table>
            </Paper>
          )}
        </Stack>
      )}
    </Drawer>
  );
}
