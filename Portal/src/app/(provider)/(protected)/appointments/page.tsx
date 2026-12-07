"use client";
import { DrawerHost, EntityActions } from "@/src/components/Drawers/DrawerHost";
import { AppointmentModal } from "@/src/components/Modals/AppointmentModal";
import { PayStatusPill } from "@/src/components/Info/PayStatusPill";
import PageLayout from "@/src/components/PageLayout";
import { PageHeader } from "@/src/components/PageHeader";
import { Fab, FAB_REPLACED_CLASS } from "@/src/components/Fab";
import { FilterBar } from "@/src/components/FilterBar";
import { ACTION_ICONS, DETAIL_ICONS, STATUS_ICONS } from "@/src/config/icons";
import {
CalendarCheck,
  Clock,
  AlertCircle,
  DollarSign,
  RefreshCw,
} from "lucide-react";
import { DataCard, DataTable, DataTableFooter, ColumnDef } from "@/src/components/DataTable";
import { TabNav } from "@/src/components/TabNav";
import { EmptyState } from "@/src/components/EmptyState";
import { StatCard } from "@/src/components/Info/StatCard";
import { ErrorBanner } from "@/src/components/Info/ErrorBanner";
import {
  AppointmentStatus,
  DEFAULT_APPT_STATUS,
  HISTORY_APPT_STATUS,
  FetchAppointmentsFilters,
} from "@/src/types/Appointment";
import { ReminderStatus } from "@/src/types/Reminder";
import { getAvatarColor, getInitials } from "@/src/utils/AvatarHelper";
import { fmtDateTime, fmtShortDate, fmtTime, todayString } from "@/src/utils/TimeUtils";
import { useRef, useState, useMemo, Suspense } from "react";
import { useFetchAppointments } from "@/src/api/appointments/useFetchAppointments";
import { useFetchPatient } from "@/src/api/patients/useFetchPatient";
import {
  ReminderStatusPill,
  EmptyStatusPill,
  AppointmentStatusPill,
} from "@/src/components/Info/StatusPill";
import { useFetchAppointmentsStats } from "@/src/api/appointments/useFetchAppointmentsStats";
import { useFetchAppointmentTypes } from "@/src/api/appointment-types/useFetchAppointmentTypes";
import { useFetchLocations } from "@/src/api/locations/useFetchLocations";
import { useListQueryState } from "@/src/hooks/useListQueryState";
import { useDateRangeFilter } from "@/src/hooks/useDateRangeFilter";
import { withAllOption } from "@/src/utils/options";
import {
  PAGE_SIZE,
  QUERY_PARAMS,
  APPT_SORT,
  SORT_DIRECTION,
  type ApptOrderBy,
} from "@/src/utils/listQuery";
import {
  useQueryState,
  parseAsString,
  parseAsArrayOf,
  parseAsStringEnum,
} from "nuqs";
import { useDrawerNavigation } from "@/src/hooks/useDrawerNavigation";
import { toUtcRangeFromLocalDay } from "@/src/components/Calendar/constants";
import { useDisplayTimezone } from "@/src/hooks/useDisplayTimezone";
import { useFormatLocale } from "@/src/i18n/LanguageProvider";
import { fmtMoney } from "@/src/utils/money";
import { useEnumLabels, type EnumLabels } from "@/src/i18n/enumLabels";
import { useTranslations } from "next-intl";

enum AppointmentTab {
  Upcoming = "upcoming",
  History = "history",
}

const tabStatuses = (tab: AppointmentTab): AppointmentStatus[] =>
  tab === AppointmentTab.Upcoming ? DEFAULT_APPT_STATUS : HISTORY_APPT_STATUS;

const statusOptions = (tab: AppointmentTab, labels: EnumLabels) =>
  withAllOption(tabStatuses(tab), labels.appointmentStatus, labels.all());

const paidOptions = (t: (key: "all" | "paid" | "unpaid") => string) => [
  { value: "", label: t("all") },
  { value: "true", label: t("paid") },
  { value: "false", label: t("unpaid") },
];

const namedOptions = (items: { id: string; name: string }[], all: string) =>
  [{ value: "", label: all }, ...items.map(({ id, name }) => ({ value: id, label: name }))];

function AppointmentsPageContent() {
  const t = useTranslations("Appointments");
  const labels = useEnumLabels();
  const timezone = useDisplayTimezone();
  const locale = useFormatLocale();
  const { stats, fetchStats } = useFetchAppointmentsStats();
  const { appointmentTypes } = useFetchAppointmentTypes();
  const { locations } = useFetchLocations();

  const [ status, setStatus ] = useQueryState(
    QUERY_PARAMS.apptStatus,
    parseAsArrayOf(parseAsString).withDefault([]),
  );
  const [ activeTab, setActiveTab ] = useQueryState(
    QUERY_PARAMS.apptTab,
    parseAsStringEnum(Object.values(AppointmentTab)).withDefault(AppointmentTab.Upcoming),
  );
  const [ paid, setPaid ] = useQueryState(
    QUERY_PARAMS.apptPaid,
    parseAsArrayOf(parseAsString).withDefault([]),
  );
  const [ typeId, setTypeId ] = useQueryState(
    QUERY_PARAMS.apptTypeId,
    parseAsString.withDefault(""),
  );
  const [ locationId, setLocationId ] = useQueryState(
    QUERY_PARAMS.apptLocationId,
    parseAsString.withDefault(""),
  );
  const [ patientId, setPatientId ] = useQueryState(
    QUERY_PARAMS.apptPatientId,
    parseAsString.withDefault(""),
  );
  const { patient: filterPatient } = useFetchPatient(patientId || null);
  const { range: dateRange, setRange: setDateRange } = useDateRangeFilter(
    QUERY_PARAMS.apptDate,
  );
  const {
    page,
    setPage,
    debouncedSearch,
    orderBy,
    setOrderBy,
    order,
    setOrder,
    handleSort,
    searchProps,
  } = useListQueryState<ApptOrderBy>({
    orderByOptions: APPT_SORT.orderBy,
    orderByDefault: APPT_SORT.orderBy[0],
    sortable: APPT_SORT.sortable,
  });

  const handleTabChange = (tab: AppointmentTab) => {
    setActiveTab(tab);
    setPage(1);
    if (tab === AppointmentTab.History) {
      setOrderBy(APPT_SORT.orderBy[0]);
      setOrder(SORT_DIRECTION.desc);
    } else {
      setOrderBy(APPT_SORT.orderBy[0]);
      setOrder(SORT_DIRECTION.asc);
    }
  };

  const [ showCreate, setShowCreate ] = useState(false);
  const actions = useRef<EntityActions>(null);
  const [ prefillDate, setPrefillDate ] = useState<string | null>(null);
  const {
    target: drawerTarget,
    close: closeDrawer,
    openAppointment,
    openPatient,
    openReminder,
  } = useDrawerNavigation();

  const filters = useMemo<FetchAppointmentsFilters>(
    () => {
      const tabDefault = tabStatuses(activeTab);
      return {
        patientId: patientId || undefined,
        status: status.length ? (status as AppointmentStatus[]) : patientId ? undefined : tabDefault,
        startAt: undefined,
        dateFrom: dateRange?.[0] ? toUtcRangeFromLocalDay(dateRange[0], timezone).dateFrom : undefined,
        dateTo: dateRange?.[1] ? toUtcRangeFromLocalDay(dateRange[1], timezone).dateTo : undefined,
        search: debouncedSearch.trim() || undefined,
        paid: paid.length ? paid[0] === "true" : undefined,
        typeId: typeId || undefined,
        locationId: locationId || undefined,
        page: page,
        pageSize: PAGE_SIZE,
        orderBy: orderBy as FetchAppointmentsFilters["orderBy"],
        order,
      };
    },
    [ status, paid, debouncedSearch, dateRange, typeId, locationId, patientId, activeTab, page, orderBy, order, timezone ],
  );

  const columns = useMemo<ColumnDef[]>(
    () => [
      { label: t("patient") },
      {
        label: t("type"),
        priority: "secondary",
        filter: {
          kind: "single-enum",
          options: namedOptions(appointmentTypes, t("all")),
          value: typeId,
          onChange: (v: string) => {
            setTypeId(v);
            setPage(1);
          },
          testId: "appointment-type-filter",
          triggerTestId: "appointment-type-filter-trigger",
        },
      },
      {
        label: t("when"),
        sortKey: "startAt",
        filter: {
          kind: "date-range",
          value: dateRange,
          onChange: (range) => {
            setDateRange(range);
            setPage(1);
          },
          testId: "appointment-date-range-filter",
          triggerTestId: "appointment-date-range-filter-trigger",
        },
      },
      {
        label: t("location"),
        priority: "secondary",
        filter: {
          kind: "single-enum",
          options: namedOptions(locations, t("all")),
          value: locationId,
          onChange: (v: string) => {
            setLocationId(v);
            setPage(1);
          },
          testId: "appointment-location-filter",
          triggerTestId: "appointment-location-filter-trigger",
        },
      },
      { label: t("reminder"), priority: "secondary" },
      {
        label: t("status"),
        sortKey: "status",
        filter: {
          kind: "enum",
          options: statusOptions(activeTab, labels),
          value: status,
          onChange: (v: string[]) => {
            setStatus(v);
            setPage(1);
          },
          testId: "appointment-status-filter",
          triggerTestId: "appointment-status-filter-trigger",
        },
      },
      {
        label: t("payment"),
        sortKey: "price",
        filter: {
          kind: "enum",
          options: paidOptions(t),
          value: paid,
          onChange: (v: string[]) => {
            setPaid(v);
            setPage(1);
          },
          testId: "appointment-paid-filter",
          triggerTestId: "appointment-paid-filter-trigger",
        },
      },
      { label: "", priority: "actions" },
    ],
    [status, paid, dateRange, typeId, locationId, activeTab, appointmentTypes, locations, setStatus, setPaid, setDateRange, setTypeId, setLocationId, setPage, labels, t],
  );

  const { appointments, loading, error, fetchAppointments, total, totalPages } =
    useFetchAppointments(filters);

  return (
    <>
      <PageLayout>
        <PageHeader
          title={t("title")}
          subtitle={todayString(timezone, locale)}
          actions={
            <>
              <button
                onClick={() => {
                  fetchAppointments();
                  fetchStats();
                }}
                className="btn-secondary"
              >
                <RefreshCw size={16} />
              </button>
              <button
                onClick={() => {
                  setShowCreate(true);
                }}
                className={`btn-primary btn-hero ${FAB_REPLACED_CLASS}`}
                data-testid="appointments-new-button"
              >
                {t("new")}
              </button>
            </>
          }
        />
        <div className="stats-grid">
          <StatCard
            label={t("today")}
            value={stats?.todayCount}
            sub={t("todaySub")}
            accent="var(--c-brand-accent)"
            icon={CalendarCheck}
          />
          <StatCard
            label={t("unconfirmed")}
            value={stats?.byStatus[ AppointmentStatus.SCHEDULED ]}
            sub={t("unconfirmedSub")}
            accent="var(--c-warning)"
            icon={Clock}
          />
          <StatCard
            label={t("unpaid")}
            value={stats?.unpaidCount}
            sub={t("unpaidSub")}
            accent="var(--c-error)"
            icon={AlertCircle}
          />
          <StatCard
            label={t("monthRevenue")}
            value={stats ? fmtMoney(stats.paidRevenueThisMonth, locale) : undefined}
            sub={t("monthRevenueSub")}
            accent="var(--c-success)"
            icon={DollarSign}
          />
        </div>
        <TabNav
          items={[
            { key: AppointmentTab.Upcoming, label: t("upcoming") },
            { key: AppointmentTab.History, label: t("history") },
          ]}
          active={activeTab}
          onSelect={(key) => handleTabChange(key as AppointmentTab)}
          testIdPrefix="appointments-tab"
        />
        {error && <ErrorBanner msg={error} onRetry={fetchAppointments} />}
        {patientId && (
          <div className="text-muted" style={{ marginBottom: 12 }}>
            {t("filteringBy", { name: `${filterPatient?.name ?? ""} ${filterPatient?.lastName ?? ""}`.trim() })}{" "}
            <button
              type="button"
              onClick={() => setPatientId("")}
              style={{ background: "none", border: "none", color: "#2563eb", cursor: "pointer", padding: 0 }}
            >
              {t("clearFilter")}
            </button>
          </div>
        )}
        <FilterBar
          {...searchProps}
          placeholder={t("search")}
          testId="appointments-search-input"
        />
        <DataTable
          columns={columns}
          rows={appointments}
          loading={loading}
          skeletonCount={6}
          testId="appointments-table"
          orderBy={orderBy}
          order={order}
          onSort={handleSort}
          total={total}
          renderRow={(a) => (
            <tr key={a.id} className="table-row" onClick={() => openAppointment(a)} data-testid={`appointment-row-${a.id}`}>
              <td className="td">
                <div className="td-identity">
                  <div
                    className="avatar avatar--sm"
                    style={{ background: getAvatarColor(a.patient.id) }}
                  >
                    {getInitials(a.patient.name, a.patient.lastName)}
                  </div>
                  <div className="td-identity__text">
                    <div
                      className="td-name__primary text-ellipsis"
                      title={`${a.patient.name} ${a.patient.lastName}`}
                    >
                      {a.patient.name} {a.patient.lastName}
                    </div>
                    <div className="td-name__secondary text-ellipsis" title={a.patient.email ?? undefined}>
                      {a.patient.email}
                    </div>
                  </div>
                </div>
              </td>
              <td className="td col--secondary">
                <span
                  className="appointment-type-label"
                >
                  <DETAIL_ICONS.calendar
                    size={14}
                    style={{ color: a.appointmentType.color || "var(--c-gray-400)" }}
                    aria-hidden="true"
                  />
                  {a.appointmentType.name}
                </span>
              </td>
              <td className="td td--datetime">
                <div>{fmtShortDate(a.startAt, timezone, locale)}</div>
                <div className="td--datetime__time">{fmtTime(a.startAt, timezone, locale)}</div>
              </td>
              <td className="td td--muted col--secondary">
                <div
                  className="location-label"
                >
                  {a.meetingUrl ? (
                    <a
                      href={a.meetingUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      className="location-label__link"
                      data-testid={`appointment-table-virtual-link-${a.id}`}
                    >
                      <DETAIL_ICONS.mapPin
                        size={14}
                        style={{ color: a.appointmentLocation.color || "var(--c-gray-400)" }}
                        aria-hidden="true"
                      />
                      {a.appointmentLocation.name}
                    </a>
                  ) : (
                    <>
                      <DETAIL_ICONS.mapPin
                        size={14}
                        style={{ color: a.appointmentLocation.color || "var(--c-gray-400)" }}
                        aria-hidden="true"
                      />
                      {a.appointmentLocation.name}
                    </>
                  )}
                </div>
              </td>
              <td className="td col--secondary">
                {a.reminder ? (
                  <ReminderStatusPill
                    status={a.reminder?.status || ReminderStatus.FAILED}
                  />
                ) : (
                  <EmptyStatusPill label={t("noReminder")} />
                )}
              </td>
              <td className="td" onClick={(e) => e.stopPropagation()}>
                <div className="td-actions">
                  <AppointmentStatusPill status={a.status} />
                  {a.status === AppointmentStatus.SCHEDULED && (
                    <button
                      type="button"
                      onClick={() => actions.current?.confirmAppointment(a)}
                      className="btn-table-action"
                      title={t("confirm")}
                      aria-label={t("confirm")}
                      data-testid={`appointment-confirm-button-${a.id}`}
                    >
                      <STATUS_ICONS.confirmed size={15} aria-hidden="true" />
                    </button>
                  )}
                </div>
              </td>
              <td className="td" onClick={(e) => e.stopPropagation()}>
                <div className="td-actions">
                  {a.status !== AppointmentStatus.CANCELLED && (
                    <>
                      <PayStatusPill paid={a.paid} />
                      {!a.paid && (
                        <button
                          type="button"
                          onClick={() => actions.current?.payAppointment(a)}
                          className="btn-table-action"
                          title={t("markPaid")}
                          aria-label={t("markPaid")}
                          data-testid={`appointment-pay-button-${a.id}`}
                        >
                          <DETAIL_ICONS.creditCard size={15} aria-hidden="true" />
                        </button>
                      )}
                    </>
                  )}
                </div>
              </td>
              <td className="td col--actions" onClick={(e) => e.stopPropagation()}>
                  <div className="td-actions">
                    <button
                      onClick={() => actions.current?.editAppointment(a)}
                      className="btn-action-edit"
                      data-testid={`appointment-edit-button-${a.id}`}
                      >
                      {t("edit")}
                    </button>
                    {(a.status == AppointmentStatus.CONFIRMED || a.status == AppointmentStatus.SCHEDULED) &&
                    (<button
                        onClick={() => actions.current?.cancelAppointment(a)}
                        className="btn-action-delete"
                        aria-label={t("cancel")}
                        data-testid={`appointment-delete-button-${a.id}`}
                      >
                        <ACTION_ICONS.close size={14} />
                      </button>
                    )}
                  </div>
              </td>
            </tr>
          )}
          renderCard={(a) => (
            <DataCard
              key={a.id}
              testId={`appointment-card-${a.id}`}
              onOpen={() => openAppointment(a)}
              leading={
                <span
                  className="avatar avatar--sm"
                  style={{ background: getAvatarColor(a.patient.id) }}
                  aria-hidden="true"
                >
                  {getInitials(a.patient.name, a.patient.lastName)}
                </span>
              }
              title={`${a.patient.name} ${a.patient.lastName}`}
              lines={[
                <span key="when" className="data-card__emph">
                  <DETAIL_ICONS.clock size={14} aria-hidden="true" />
                  {fmtDateTime(a.startAt, timezone, locale)}
                </span>,
                <span key="type">
                  <DETAIL_ICONS.calendar
                    size={14}
                    style={{ color: a.appointmentType.color || "var(--c-gray-400)" }}
                    aria-hidden="true"
                  />
                  {a.appointmentType.name}
                </span>,
              ]}
              badges={
                <>
                  <AppointmentStatusPill status={a.status} />
                  {a.status !== AppointmentStatus.CANCELLED && <PayStatusPill paid={a.paid} standalone />}
                </>
              }
            />
          )}
          emptyState={error ? undefined : (
            <EmptyState
              icon={STATUS_ICONS.search}
              title={t("noResults")}
              sub={t("noResultsSub")}
            />
          )}
          footer={
            <DataTableFooter
              page={page}
              total={total}
              totalPages={totalPages}
              pageSize={PAGE_SIZE}
              label={t("countLabel")}
              onPageChange={setPage}
              testIdPrefix="appointments-pagination"
            />
          }
        />
        <Fab label={t("new")} onClick={() => setShowCreate(true)} testId="appointments-fab-new-appointment" />
      </PageLayout>
      {showCreate && (
        <AppointmentModal
          appt={undefined}
          prefillDate={prefillDate}
          onClose={() => {
            setShowCreate(false);
            setPrefillDate(null);
          }}
          onSaved={() => {
            fetchAppointments();
            fetchStats();
          }}
        />
      )}
      <DrawerHost
        actionsRef={actions}
        target={drawerTarget}
        onClose={closeDrawer}
        onViewAppointment={openAppointment}
        onViewPatient={openPatient}
        onViewReminder={openReminder}
        onChanged={() => {
          fetchAppointments();
          fetchStats();
        }}
      />
    </>
  );
}

export default function AppointmentsPage() {
  return (
    <Suspense>
      <AppointmentsPageContent />
    </Suspense>
  );
}
