"use client";

import {
  Stack,
  Text,
  Group,
  Paper,
  Badge,
  Flex,
  Button,
  ScrollArea,
  Divider,
} from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { useState, useEffect, useMemo } from "react";
import { useForm } from "@mantine/form";
import { IconCheck, IconEye, IconX } from "@tabler/icons-react";
import "@mantine/dates/styles.css";
import { CardHeader } from "@/components/dispatch/CardHeader";
import { ReviewModal } from "@/components/dispatch/ReviewModal";
import { ClientWithRoutes, Driver, Helper, Truck } from "@/lib/db/schema";
import { ClientSection } from "@/components/dispatch/ClientSection";
import { LocationSection } from "@/components/dispatch/LocationSection";
import { TruckSection } from "@/components/dispatch/TruckSection";
import { PersonnelSection } from "@/components/dispatch/PersonnelSection";

import { DispatchFormValues } from "@/types/dispatch";
import { useQueryClient } from "@tanstack/react-query";
import { CLIENTS_QUERY_KEY, TRUCKS_QUERY_KEY, fetchMasterClients, fetchMasterTrucks } from "@/hooks/useMasterData";
import { getDriverAction } from "@/lib/actions/drivers";
import { getHelperAction } from "@/lib/actions/helpers";
import { useUser } from "@clerk/nextjs";
import { toTitleCase } from "@/lib/utils/stringFormat";
import {
  createBookingAction,
  getAvailabilityBookingsAction,
  updateBookingAction,
} from "@/lib/actions/booking";
import { AvailabilityBooking, computeAvailability } from "@/lib/utils/availability";
import {
  CreateBookingInput,
  UpdateBookingInput,
} from "@/lib/validations/booking";
import { useDispatch } from "../context/dispatch-context";
import { DispatchModuleSkeleton } from "@/components/ui/ModuleSkeletons";

export const inputStyles = {
  label: {
    fontSize: "10px",
    fontWeight: 700,
    color: "var(--mantine-color-gray-7)",
    textTransform: "uppercase" as const,
    letterSpacing: "0.5px",
    marginBottom: "4px",
  },
  input: {
    fontSize: "11px",
    fontWeight: 600,
    textTransform: "uppercase" as const,
  },
};

export default function DispatchPage() {
  const { user } = useUser();
  const queryClient = useQueryClient();
  const userRole = (user?.publicMetadata?.role as string) || "";

  const [isLoading, setIsLoading] = useState(true);

  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [helpers, setHelpers] = useState<Helper[]>([]);
  const [clients, setClients] = useState<ClientWithRoutes[]>([]);
  const [trucks, setTrucks] = useState<Truck[]>([]);
  const [allBookings, setAllBookings] = useState<AvailabilityBooking[]>([]);
  const { editingRecord, setEditingRecord } = useDispatch();
  const isEditMode = !!editingRecord;

  const [reviewOpened, setReviewOpened] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isGeneratingDr, setIsGeneratingDr] = useState(false);

  const form = useForm<DispatchFormValues>({
    initialValues: {
      clientName: null,
      clientRate: "",
      ruta: "",
      pickupLocations: [
        { id: 1, location: "" },
      ],
      pickupLocation: "",
      bookingDr: "",
      invoiceNo: "",
      noOfDrops: "",
      pickupDate: null,
      pickupTime: "",
      dropOffs: [
        { id: 1, location: "", storeName: "", invoiceNo: "", contactPerson: "", contactNo: "" },
      ],
      plateNo: null,
      truckerRate: "",
      driverName: null,
      drivers: [],
      helpers: [],
    },
    validate: {
      clientName: (value) => (!value ? "Client is required" : null),
      clientRate: (value, values) => {
        if (!values.clientName) return null;
        return !value?.toString().trim() ||
          isNaN(Number(value)) ||
          Number(value) <= 0
          ? "Valid client rate is required"
          : null;
      },
      ruta: (value, values) => {
        if (!values.clientName) return null;
        return !value?.trim() ? "Route is required" : null;
      },
      pickupLocations: {
        location: (value, values, path) => {
          if (path === "pickupLocations.0.location" && !value?.trim()) {
            return "Pickup location is required";
          }
          return null;
        },
      },
      noOfDrops: (value) =>
        !value || Number(value) < 1 ? "At least 1 drop required" : null,
      pickupDate: (value) => (!value ? "Pickup date is required" : null),
      pickupTime: (value) => (!value ? "Pickup time is required" : null),
      dropOffs: {
        location: (value) => (!value?.trim() ? "Location is required" : null),
      },
      plateNo: (value) => (!value ? "Plate number is required" : null),
      truckerRate: (value, values) => {
        if (!values.plateNo) return null;
        return !value?.toString().trim() ||
          isNaN(Number(value)) ||
          Number(value) <= 0
          ? "Valid trucker rate is required"
          : null;
      },
      drivers: (value, values) => {
        const list = value ?? [];
        if (list.length === 0 && !values.driverName) {
          return "At least 1 driver is required";
        }
        return null;
      },
    },
  });

  // Compute availability window (busy within 2 hours of pickup time)
  const availability = useMemo(() => {
    return computeAvailability(
      allBookings,
      form.values.pickupDate,
      form.values.pickupTime,
      editingRecord?.id ? String(editingRecord.id) : undefined
    );
  }, [allBookings, form.values.pickupDate, form.values.pickupTime, editingRecord?.id]);

  const availableDrivers = useMemo(() => {
    return drivers.filter(
      (d) => !availability.busyDriverNames.has(d.driverName.trim().toUpperCase())
    );
  }, [drivers, availability]);

  const availableHelpers = useMemo(() => {
    return helpers.filter(
      (h) =>
        !availability.busyHelperIds.has(String(h.id)) &&
        !availability.busyHelperNames.has(h.helperName.trim().toUpperCase())
    );
  }, [helpers, availability]);

  const availableTrucks = useMemo(() => {
    return trucks.filter(
      (t) => !availability.busyPlateNumbers.has(t.plateNumber.trim().toUpperCase())
    );
  }, [trucks, availability]);

  const selectedClient =
    clients.find((c) => c.clientName === form.values.clientName) ?? null;
  const selectedTruck =
    trucks.find((t) => t.plateNumber === form.values.plateNo) ?? null;

  // On Load
  useEffect(() => {
    async function fetchDispatchersData() {
      const [trucks, clients, driversRes, helpersRes, bookingsRes] = await Promise.all(
        [
          queryClient.fetchQuery({
            queryKey: TRUCKS_QUERY_KEY,
            queryFn: fetchMasterTrucks,
            staleTime: 5 * 60 * 1000,
          }),
          queryClient.fetchQuery({
            queryKey: CLIENTS_QUERY_KEY,
            queryFn: fetchMasterClients,
            staleTime: 5 * 60 * 1000,
          }),
          getDriverAction(),
          getHelperAction(),
          getAvailabilityBookingsAction(),
        ],
      );

      if (trucks) setTrucks(trucks as any);
      if (clients) setClients(clients as any);
      if (driversRes.data) setDrivers(driversRes.data);
      if (helpersRes.data) setHelpers(helpersRes.data);
      if (bookingsRes?.data) setAllBookings(bookingsRes.data);
      setIsLoading(false);
    }

    fetchDispatchersData();
  }, []);

  const handleOpenReview = () => {
    console.log(form.values);
    form.setFieldValue(
      "noOfDrops",
      form.values.dropOffs.filter((drop) => drop.location.trim().length > 0)
        .length,
    );
    const validation = form.validate();

    if (validation.hasErrors) {
      console.log(validation.errors);
      return;
    }

    const selectedDrivers = form.values.drivers || [];
    for (const d of selectedDrivers) {
      if (availability.busyDriverNames.has(d.driverName.trim().toUpperCase())) {
        notifications.show({
          title: "Driver Unavailable",
          message: `Driver "${d.driverName}" is currently assigned to another trip within this 2-hour pickup window.`,
          color: "red",
        });
        return;
      }
    }

    if (form.values.plateNo && availability.busyPlateNumbers.has(form.values.plateNo.trim().toUpperCase())) {
      notifications.show({
        title: "Truck Unavailable",
        message: `Truck "${form.values.plateNo}" is currently assigned to another trip within this 2-hour pickup window.`,
        color: "red",
      });
      return;
    }

    for (const h of form.values.helpers) {
      if (
        availability.busyHelperIds.has(String(h.id)) ||
        availability.busyHelperNames.has(h.helperName.trim().toUpperCase())
      ) {
        notifications.show({
          title: "Helper Unavailable",
          message: `Helper "${h.helperName}" is currently assigned to another trip within this 2-hour pickup window.`,
          color: "red",
        });
        return;
      }
    }

    setReviewOpened(true);
  };

  const handleConfirmSubmit = async () => {
    if (isSubmitting) return;
    setIsSubmitting(true);

    const selectedClient = clients.find(
      (client) => client.clientName.trim() == form.values.clientName!.trim(),
    )!;

    const formDrivers = form.values.drivers || [];
    const selectedDrivers = formDrivers.length > 0
      ? formDrivers
      : (form.values.driverName
          ? drivers.filter((d) => d.driverName.trim().toUpperCase() === form.values.driverName?.trim().toUpperCase())
          : []);

    if (selectedDrivers.length === 0) {
      notifications.show({
        title: "Validation Error",
        message: "At least one driver is required.",
        color: "red",
      });
      setIsSubmitting(false);
      return;
    }

    const primaryDriver = selectedDrivers[0];
    const combinedDriverNames = selectedDrivers
      .map((d) => d.driverName.trim().toUpperCase())
      .join(", ");

    const selectedTruck = trucks.find(
      (truck) => truck.plateNumber.trim() == form.values.plateNo!.trim(),
    )!;

    const helpers = form.values.helpers.map((helper) => helper.id);

    const isIpi =
      selectedClient.clientName.toLowerCase().includes("ipi") ||
      selectedClient.clientName.toLowerCase().includes("international");

    const drops = form.values.dropOffs
      .filter((drop) => drop.location.trim().length > 0 || (drop.storeName && drop.storeName.trim().length > 0))
      .map((drop, index) => {
        const store = drop.storeName?.trim();
        const loc = drop.location.trim();
        const combined = isIpi && store ? `${store} - ${loc}` : (loc || store || "");
        return {
          sequenceNumber: index + 1,
          locationName: combined.toUpperCase(),
        };
      });

    const dropInvoices = isIpi
      ? (form.values.invoiceNo?.trim() || form.values.dropOffs.map((d) => d.invoiceNo?.trim()).filter(Boolean)[0] || "")
      : "";

    const payload: CreateBookingInput = {
      bookingDate: new Date().toISOString().split("T")[0],
      bookedBy: userRole,
      bookingDRNo: (form.values.bookingDr ?? "").trim().toUpperCase(),
      clientId: selectedClient.id,
      clientName: selectedClient.clientName,
      clientRate: form.values.clientRate,
      ruta: (form.values.ruta ?? "").trim().toUpperCase(),
      pickupDate: form.values.pickupDate ? form.values.pickupDate.toISOString() : "",
      pickupTime: form.values.pickupTime,
      pickupLocation: (
        (form.values.pickupLocations ?? [])
          .filter((p) => p.location.trim().length > 0)
          .map((p) => p.location.trim().toUpperCase())
          .join(String.fromCharCode(10)) || (form.values.pickupLocation ?? "").trim().toUpperCase()
      ),
      driverId: primaryDriver.id,
      driverName: combinedDriverNames,
      plateNumber: selectedTruck.plateNumber,
      fleetType: selectedTruck.fleetType!,
      trucker: selectedTruck.unitType!,
      truckerRate: form.values.truckerRate,
      numberOfDrops: form.values.noOfDrops as number,
      helpers: helpers,
      drops: drops,
      tripRemarks: dropInvoices || undefined,
    };

    let result;

    if (isEditMode && editingRecord) {
      const updatePayload: UpdateBookingInput = {
        ...payload,
        id: String(editingRecord.id),
      };

      result = await updateBookingAction(updatePayload);
    } else {
      result = await createBookingAction(payload);
    }
    console.log("createBookingAction result", result);

    if (result.serverError) {
      console.error("❌ SERVER ERROR DETAILS:", result.serverError);
      const isDuplicate = result.serverError.toLowerCase().includes("already recorded");
      if (isDuplicate) {
        form.setFieldError("bookingDr", "This Booking / DR# is already recorded in the system.");
      }
      notifications.show({
        title: isDuplicate ? "Duplicate Record" : "Database Transaction Failed",
        message: result.serverError,
        color: "red",
      });
      setIsSubmitting(false);
      setReviewOpened(false);
      return;
    }

    if (result.validationErrors) {
      notifications.show({
        title: "Validation Error",
        message: "Please check your form input fields and try again.",
        color: "red",
        icon: <IconX size={16} />,
      });
      setIsSubmitting(false);
      setReviewOpened(false);
      return;
    }

    if (!result.data) {
      notifications.show({
        title: "Submission failed",
        message: "The booking action finished without returning saved data.",
        color: "red",
      });
      setIsSubmitting(false);
      setReviewOpened(false);
      return;
    }

    notifications.show({
      title: "Dispatch submitted",
      message: "The dispatch form was submitted successfully.",
      color: "green",
      icon: <IconCheck size={16} />,
    });
    form.reset();
    setEditingRecord(null);
    setIsSubmitting(false);
    setReviewOpened(false);
  };

  const handleEditRedirect = () => {
    setReviewOpened(false);
  };

  const handleReset = () => {
    setEditingRecord(null);
    form.reset();
  };

  useEffect(() => {
    if (isLoading || !editingRecord) return;

    const helperNames =
      editingRecord.helper !== "No Helper"
        ? editingRecord.helper.split(", ").filter(Boolean)
        : [];

    const matchedHelpers = helpers.filter((h) =>
      helperNames.includes(h.helperName),
    );

    const isEditIpi =
      (editingRecord.clientName ?? "").toLowerCase().includes("ipi") ||
      (editingRecord.clientName ?? "").toLowerCase().includes("international");

    const invoicesList = isEditIpi && editingRecord.tripRemarks
      ? editingRecord.tripRemarks.split("\n").map((s) => s.trim())
      : [];

    const drops =
      (editingRecord.rawDrops ?? []).length > 0
        ? editingRecord.rawDrops!.map((d, i) => {
            let storeName = "";
            let location = d.locationName;
            if (isEditIpi && d.locationName.includes(" - ")) {
              const parts = d.locationName.split(" - ");
              storeName = parts[0].trim();
              location = parts.slice(1).join(" - ").trim();
            }
            return {
              id: Date.now() + i,
              storeName,
              invoiceNo: invoicesList[i] || "",
              location,
              contactPerson: "",
              contactNo: "",
            };
          })
        : [{ id: Date.now(), location: "", storeName: "", invoiceNo: "", contactPerson: "", contactNo: "" }];

    const driverNames = (editingRecord.driverName ?? "")
      .split(",")
      .map((d) => d.trim().toUpperCase())
      .filter(Boolean);

    let matchedDrivers = drivers.filter((d) =>
      driverNames.includes(d.driverName.trim().toUpperCase())
    );
    if (matchedDrivers.length === 0 && editingRecord.driverName) {
      const singleMatch = drivers.find(
        (d) => d.driverName.trim().toUpperCase() === editingRecord.driverName?.trim().toUpperCase()
      );
      if (singleMatch) matchedDrivers = [singleMatch];
    }

    form.setValues({
      clientName: editingRecord.clientName ?? null,
      clientRate: String(editingRecord.tripRate ?? ""),
      ruta: editingRecord.ruta ?? "",
      pickupLocations:
        (editingRecord.pickLocation ?? "").split(String.fromCharCode(10)).filter(Boolean).length > 0
          ? (editingRecord.pickLocation ?? "")
              .split(String.fromCharCode(10))
              .map((loc, i) => ({
                id: Date.now() + i + 100,
                location: loc.trim(),
              }))
          : [{ id: Date.now() + 100, location: editingRecord.pickLocation ?? "" }],
      pickupLocation: editingRecord.pickLocation ?? "",
      bookingDr: editingRecord.bookingDRNo ?? "",
      invoiceNo: editingRecord.tripRemarks ?? "",
      noOfDrops: editingRecord.noOfDrops ?? "",
      pickupDate: editingRecord.pickUpDate
        ? new Date(editingRecord.pickUpDate)
        : null,
      pickupTime: editingRecord.rawPickupTime ?? "",
      dropOffs: drops,
      plateNo: editingRecord.plateNo ?? null,
      truckerRate: String(editingRecord.truckerRate ?? ""),
      driverName: editingRecord.driverName ?? null,
      drivers: matchedDrivers,
      helpers: matchedHelpers,
    });
  }, [isLoading, editingRecord]);
  if (isLoading) return <DispatchModuleSkeleton />;

  const badgeStyles = {
    root: { height: 22, padding: "0 8px" },
    label: {
      fontSize: "10px",
      fontWeight: 800,
      textTransform: "none" as const,
    },
  };
  return (
    <>
      <ReviewModal
        opened={reviewOpened}
        onClose={() => setReviewOpened(false)}
        onConfirm={handleConfirmSubmit}
        onEdit={handleEditRedirect}
        values={form.values}
        selectedTruck={selectedTruck}
        loading={isSubmitting}
      />

      <ScrollArea h="calc(100vh - 72px)" scrollbars="y">
        <Stack gap="md">
          <Group justify="space-between" align="center">
            <Group gap={8}>
              {isEditMode ? (
                <>
                  <Badge
                    variant="filled"
                    color="orange.6"
                    radius="sm"
                    styles={badgeStyles}
                  >
                    Edit Mode
                  </Badge>
                  <Text style={{ fontSize: "10px" }} c="dimmed" fw={500}>
                    Editing Dispatch #{editingRecord?.bookingDRNo}
                  </Text>
                </>
              ) : (
                <>
                  <Badge
                    variant="filled"
                    color="blue.6"
                    radius="sm"
                    styles={badgeStyles}
                  >
                    Booking Form
                  </Badge>
                  <Text style={{ fontSize: "10px" }} c="dimmed" fw={500}>
                    Create and manage trip dispatches
                  </Text>
                </>
              )}
            </Group>
            <Badge
              variant="light"
              color="blue"
              radius="sm"
              styles={{
                label: { fontSize: "9px" },
                root: { height: 18 },
              }}
            >
              {new Date().toLocaleDateString("en-US", {
                month: "long",
                day: "numeric",
                year: "numeric",
              })}
            </Badge>
          </Group>

          <Flex justify="center" px="md">
            <Paper withBorder radius="md" p="lg" w="100%">
              <CardHeader
                title="Trip Booking Details"
                subtitle={
                  <Text style={{ fontSize: "10px" }} c="dimmed">
                    Fill in all required fields
                  </Text>
                }
              />

              <ClientSection form={form} clients={clients} />

              <LocationSection form={form} isGeneratingDr={isGeneratingDr} />

              <TruckSection
                form={form}
                trucks={availableTrucks.filter((t: Truck) => t.isActive || t.plateNumber === form.values.plateNo)}
                selectedTruck={selectedTruck}
                setIsGeneratingDr={setIsGeneratingDr}
              />

              <PersonnelSection
                form={form}
                drivers={availableDrivers.filter((d: Driver) => d.isActive || d.driverName === form.values.driverName)}
                helpers={availableHelpers.filter((h: Helper) => h.isActive || form.values.helpers.some((sh) => sh.id === h.id))}
              />

              <Divider my="md" />

              <Group flex={1}>
                <Button
                  variant="light"
                  color={isEditMode ? "orange" : "gray"}
                  leftSection={<IconX size={14} />}
                  styles={{
                    root: { height: 36 },
                    label: { fontSize: "11px", fontWeight: 700 },
                  }}
                  onClick={handleReset}
                >
                  {isEditMode ? "Cancel Edit" : "Reset"}
                </Button>
                <Button
                  color="blue.6"
                  leftSection={<IconEye size={14} />}
                  styles={{
                    root: { height: 36 },
                    label: { fontSize: "11px", fontWeight: 700 },
                  }}
                  onClick={handleOpenReview}
                >
                  Review & Submit
                </Button>

                <Text component="div" ml="auto" fz="10px" fw={700} c="dimmed">
                  Booked by:{" "}
                  <Badge size="xs" variant="light" color="blue" radius="sm">
                    {" "}
                    {toTitleCase(userRole)}{" "}
                  </Badge>
                </Text>
              </Group>
            </Paper>
          </Flex>
        </Stack>
      </ScrollArea>
    </>
  );
}
