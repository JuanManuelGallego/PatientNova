import type { useTranslations } from "next-intl";
import { isAdminRole, isSuperAdmin, type User } from "@/src/types/User";

/**
 * Provider navigation: the one source the sidebar renders. Add a page here,
 * with its `visible` rule, instead of special-casing it in `Sidebar`.
 */

export type NavItemId =
    | "dashboard"
    | "patients"
    | "medical-records"
    | "appointments"
    | "calendar"
    | "reminders"
    | "requests"
    | "activity"
    | "users"
    | "settings";

export interface NavContext {
    user: User | null;
    /** The booking-request inbox is on for this user (admin with the portal enabled). */
    inboxEnabled: boolean;
}

/** A key of the `Nav` messages; renderers word it with `useTranslations("Nav")`. */
export type NavLabel = Parameters<ReturnType<typeof useTranslations<"Nav">>>[ 0 ];

export interface NavItem<Id extends string = NavItemId> {
    id: Id;
    path: string;
    href?: string;
    label: NavLabel;
    visible?: (ctx: NavContext) => boolean;
}

export interface NavGroup<Id extends string = NavItemId> {
    id: string;
    label?: NavLabel;
    items: NavItem<Id>[];
}

export const DESKTOP_NAV_QUERY = "(min-width: 1024px)";

export const ACTIVITY_PATH = "/activity";
export const ADMIN_USERS_PATH = "/admin/users";
/** Where "Mi cuenta" leads. */
export const ACCOUNT_PATH = "/settings/account";

/** The sidebar, top to bottom. */
export const NAV_GROUPS: NavGroup[] = [
    {
        id: "main",
        items: [ { id: "dashboard", path: "/dashboard", label: "items.dashboard" } ],
    },
    {
        id: "clinic",
        label: "groups.clinic",
        items: [
            { id: "patients", path: "/patients", label: "items.patients" },
            { id: "medical-records", path: "/medical-records", label: "items.medicalRecords" },
            { id: "appointments", path: "/appointments", label: "items.appointments" },
            { id: "calendar", path: "/calendar", label: "items.calendar" },
            { id: "reminders", path: "/reminders", label: "items.reminders" },
            { id: "requests", path: "/requests", label: "items.requests", visible: (ctx) => ctx.inboxEnabled },
        ],
    },
    {
        id: "admin",
        label: "groups.admin",
        items: [
            { id: "activity", path: ACTIVITY_PATH, label: "items.activity", visible: (ctx) => isAdminRole(ctx.user?.role) },
            { id: "users", path: ADMIN_USERS_PATH, label: "items.users", visible: (ctx) => isSuperAdmin(ctx.user?.role) },
            { id: "settings", path: "/settings", href: settingsHref("account"), label: "items.settings" },
        ],
    },
];

const isVisible = <Id extends string>(item: NavItem<Id>, ctx: NavContext) => !item.visible || item.visible(ctx);

/** Drops hidden items, then groups left empty. */
export function visibleGroups<Id extends string>(groups: NavGroup<Id>[], ctx: NavContext): NavGroup<Id>[] {
    return groups
        .map((group) => ({ ...group, items: group.items.filter((item) => isVisible(item, ctx)) }))
        .filter((group) => group.items.length > 0);
}

const TAB_BAR: NavItemId[] = [ "calendar", "appointments", "patients", "requests", "reminders" ];

export function tabBarItems(ctx: NavContext): NavItem[] {
    const visible = visibleGroups(NAV_GROUPS, ctx).flatMap((group) => group.items);
    return TAB_BAR.flatMap((id) => visible.filter((candidate) => candidate.id === id));
}

/** Active on the page itself and on any sub-route, never on a sibling sharing a prefix. */
export function isNavItemActive(pathname: string, path: string): boolean {
    return pathname === path || pathname.startsWith(`${path}/`);
}

export function activityHref(filter: { entityId?: string; portalPatientId?: string }): string {
    const params = new URLSearchParams();
    if (filter.entityId) params.set("entityId", filter.entityId);
    if (filter.portalPatientId) params.set("portalPatientId", filter.portalPatientId);
    const query = params.toString();
    return query ? `${ACTIVITY_PATH}?${query}` : ACTIVITY_PATH;
}

export type SettingsSectionId = "account" | "notifications" | "practice" | "services" | "patient-types" | "booking" | "integrations";

export function settingsHref(id: SettingsSectionId, anchor?: string): string {
    return `/settings/${id}${anchor ? `#${anchor}` : ""}`;
}

export const SETTINGS_NAV: NavGroup<SettingsSectionId>[] = [
    {
        id: "you",
        label: "settingsGroups.you",
        items: [
            { id: "account", path: settingsHref("account"), label: "settingsItems.account" },
            { id: "notifications", path: settingsHref("notifications"), label: "settingsItems.notifications" },
        ],
    },
    {
        id: "clinic",
        label: "settingsGroups.clinic",
        items: [
            { id: "practice", path: settingsHref("practice"), label: "settingsItems.practice" },
            { id: "services", path: settingsHref("services"), label: "settingsItems.services" },
            { id: "patient-types", path: settingsHref("patient-types"), label: "settingsItems.patientTypes" },
            { id: "booking", path: settingsHref("booking"), label: "settingsItems.booking" },
        ],
    },
    {
        id: "connections",
        label: "settingsGroups.connections",
        items: [ { id: "integrations", path: settingsHref("integrations"), label: "settingsItems.integrations" } ],
    },
];

export function settingsSectionOf(pathname: string): SettingsSectionId | null {
    const item = SETTINGS_NAV.flatMap((g) => g.items).find((i) => isNavItemActive(pathname, i.path));
    return item?.id ?? null;
}
