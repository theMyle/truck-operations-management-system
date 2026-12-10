"use client";
import Link from "next/link";
import {
  AppShell,
  Burger,
  NavLink,
  Stack,
  Text,
  Box,
  Group,
  Avatar,
  Menu,
  UnstyledButton,
  Tooltip,
  ActionIcon,
} from "@mantine/core";
import { useDisclosure } from "@mantine/hooks";
import {
  IconDashboard,
  IconSend,
  IconReceipt2,
  IconRoute,
  IconLayoutSidebarLeftCollapse,
  IconLayoutSidebarLeftExpand,
  IconTruckDelivery,
  IconUserPlus,
  IconTools,
  IconAlertOctagon,
  IconChartBar,
  IconReportMoney,
  Icon,
} from "@tabler/icons-react";
import Image from "next/image";
import LOGO from "../assets/logo.png";
import { useUser } from "@clerk/nextjs";
import { usePathname } from "next/navigation";
import { DispatchProvider } from "./context/dispatch-context";
import { SidebarNav, NavItem } from "../../components/SidebarNav";
import { UserCard } from "../../components/UserCard";
import { PodCleanupNotification } from "../../components/pod-cleanup/PodCleanupNotification";
import { UserRole } from "@/types/user";

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user, isLoaded } = useUser();
  const [mobileOpened, { toggle: toggleMobile }] = useDisclosure();
  const [desktopOpened, { toggle: toggleDesktop }] = useDisclosure(true);

  const pathname = usePathname();
  const userRole = (user?.publicMetadata?.role as string) || "";

  const navItems: NavItem[] = [
    {
      label: "Dashboard",
      icon: IconDashboard,
      href: "/dashboard",
      allowedRoles: [UserRole.ADMIN],
    },
    {
      label: "Booking Form",
      icon: IconSend,
      href: "/dispatch",
      allowedRoles: [UserRole.ADMIN, UserRole.DISPATCH_OFFICER],
    },
    {
      label: "Booking List",
      icon: IconTruckDelivery,
      href: "/booking",
      allowedRoles: [UserRole.ADMIN, UserRole.DISPATCH_OFFICER],
    },
    {
      label: "Trip Logs",
      icon: IconRoute,
      href: "/trip-logs",
      allowedRoles: [
        UserRole.ADMIN,
        UserRole.COORDINATOR,
        UserRole.BILLING_CLERK,
      ],
    },
    {
      label: "Billing",
      icon: IconReceipt2,
      href: "/billing",
      allowedRoles: [UserRole.ADMIN, UserRole.BILLING_CLERK],
    },
    {
      label: "Truck Performance",
      icon: IconReportMoney,
      href: "/truck-performance",
      allowedRoles: [UserRole.ADMIN],
    },
    {
      label: "KPI",
      icon: IconChartBar,
      allowedRoles: [UserRole.ADMIN, UserRole.DISPATCH_OFFICER, UserRole.COORDINATOR, UserRole.BILLING_CLERK],
      children: [
        {
          label: "Krisdomingo",
          icon: IconAlertOctagon,
          href: "/demerit",
          allowedRoles: [UserRole.ADMIN, UserRole.DISPATCH_OFFICER, UserRole.COORDINATOR, UserRole.BILLING_CLERK],
        },
        {
          label: "PMS",
          icon: IconTools,
          href: "/pms",
          allowedRoles: [UserRole.ADMIN, UserRole.DISPATCH_OFFICER, UserRole.COORDINATOR,],
        },
      ],
    },
    {
      label: "Registration",
      icon: IconUserPlus,
      href: "/registration",
      allowedRoles: [UserRole.ADMIN, UserRole.DISPATCH_OFFICER],
    },
    {
      label: "Accounts",
      icon: IconUserPlus,
      href: "/accounts",
      allowedRoles: [UserRole.ADMIN],
    },
  ];

  const visibleNavItems = navItems
    .filter((item) => item.allowedRoles?.includes(userRole as UserRole))
    .map((item) => {
      if (item.children) {
        return {
          ...item,
          children: item.children.filter((child) =>
            child.allowedRoles?.includes(userRole as UserRole)
          ),
        };
      }
      return item;
    });

  const navSections = [
    {
      title: "Overview",
      items: visibleNavItems.filter((item) =>
        ["/dashboard"].includes(item.href || ""),
      ),
    },
    {
      title: "Operations",
      items: visibleNavItems.filter((item) =>
        ["/dispatch", "/booking", "/trip-logs"].includes(item.href || ""),
      ),
    },
    {
      title: "Finance",
      items: visibleNavItems.filter((item) =>
        ["/billing", "/truck-performance"].includes(item.href || ""),
      ),
    },
    {
      title: "Management",
      items: visibleNavItems.filter((item) =>
        ["KPI", "/registration", "/accounts"].includes(item.href || item.label),
      ),
    },
  ].filter((section) => section.items.length > 0);

  if (!isLoaded) return null;

  return (
    <DispatchProvider>
      <AppShell
        header={{ height: 40 }}
        navbar={{
          width: 200,
          breakpoint: "sm",
          collapsed: { mobile: !mobileOpened, desktop: !desktopOpened },
        }}
        padding="md"
      >
        <AppShell.Header px="md">
          <Group h="100%" justify="space-between">
            <Group gap={8}>
              {/* Mobile burger */}
              <Burger
                opened={mobileOpened}
                onClick={toggleMobile}
                hiddenFrom="sm"
                size="sm"
              />
              {/* Desktop collapse toggle */}
              <Tooltip
                label={desktopOpened ? "Collapse sidebar" : "Expand sidebar"}
                position="right"
                withArrow
                fz={10}
                visibleFrom="sm"
              >
                <ActionIcon
                  variant="subtle"
                  color="gray"
                  size="sm"
                  visibleFrom="sm"
                  onClick={toggleDesktop}
                  aria-label="Toggle sidebar"
                >
                  {desktopOpened ? (
                    <IconLayoutSidebarLeftCollapse size={16} />
                  ) : (
                    <IconLayoutSidebarLeftExpand size={16} />
                  )}
                </ActionIcon>
              </Tooltip>

              <Image
                src={LOGO}
                alt="KRIS DOMINGO Logo"
                width={30}
                height={30}
                priority
                style={{ objectFit: "contain" }}
              />

              <Text fw={900} size="sm" lts={-0.5} c="blue.6">
                KRIS
                <Text span c="gray.9">
                  DOMINGO
                </Text>
              </Text>
            </Group>

            <Group gap={8}>
              <PodCleanupNotification />
            </Group>
          </Group>
        </AppShell.Header>

        <AppShell.Navbar p="xs">
          <AppShell.Section grow mt="xs">
            {/* Nav Component */}
            <SidebarNav sections={navSections} pathname={pathname} />
          </AppShell.Section>

          <AppShell.Section
            p="xs"
            style={{ borderTop: "1px solid var(--mantine-color-gray-2)" }}
          >
            {/* User Card */}
            <UserCard user={user} userRole={userRole} />
          </AppShell.Section>
        </AppShell.Navbar>

        <AppShell.Main bg="gray.0" h="100dvh">
          {children}
        </AppShell.Main>
      </AppShell>
    </DispatchProvider>
  );
}
