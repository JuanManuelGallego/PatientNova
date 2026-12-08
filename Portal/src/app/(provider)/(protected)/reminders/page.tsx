"use client";
import { useMemo, useRef, useState, Suspense } from "react";
import {
  FetchRemindersFilters,
  MAX_RETRIES,
  Reminder,
  ReminderStatus,
} from "@/src/types/Reminder";
import { capitalize, fmtDateTime, fmtRelative, todayString } from "@/src/utils/TimeUtils";
import { StatCard } from "@/src/components/Info/StatCard";
import { ReminderModal } from "@/src/components/Modals/ReminderModal";
import { DrawerHost, EntityActions } from "@/src/components/Drawers/DrawerHost";
import { BulkSendWizard } from "@/src/components/Reminders/BulkSendWizard";
import { EmptyState } from "@/src/components/EmptyState";
import {
  DataCard,
  DataTable,
  DataTableFooter,
  ColumnDef,
} from "@/src/components/DataTable";
import { TabNav } from "@/src/components/TabNav";
import { useFetchReminders } from "@/src/api/reminders/useFetchReminders";
import { useFetchAllPatients } from "@/src/api/patients/useFetchAllPatients";
import { useFetchPatient } from "@/src/api/patients/useFetchPatient";
import { ErrorBanner } from "@/src/components/Info/ErrorBanner";
import { ReminderStatusPill } from "@/src/components/Info/StatusPill";
import PageLayout from "@/src/components/PageLayout";
import { PageHeader } from "@/src/components/PageHeader";
import { FilterBar } from "@/src/components/FilterBar";
import { useFetchRemindersStats } from "@/src/api/reminders/useFetchRemindersStats";
import { ACTION_ICONS, STATUS_ICONS } from "@/src/config/icons";
import { Megaphone, Send, AlertTriangle, RefreshCw } from "lucide-react";
import type { ReactNode } from "react";
import { useListQueryState } from "@/src/hooks/useListQueryState";
import { useDateRangeFilter } from "@/src/hooks/useDateRangeFilter";
import { DateRangeValue } from "@/src/components/DateRangePicker";
import { withAllOption } from "@/src/utils/options";
import {
  PAGE_SIZE,
  QUERY_PARAMS,
  REMINDER_SORT,
  SORT_DIRECTION,
  type ReminderOrderBy,
} from "@/src/utils/listQuery";
import {
  useQueryState,
  parseAsString,
  parseAsStringEnum,
  parseAsArrayOf,
} from "nuqs";
import { useDrawerNavigation } from "@/src/hooks/useDrawerNavigation";
import { toUtcRangeFromLocalDay } from "@/src/components/Calendar/constants";
import { useDisplayTimezone } from "@/src/hooks/useDisplayTimezone";
import { useReminderError } from "@/src/hooks/useReminderError";
import { useEnumLabels, type EnumLabels } from "@/src/i18n/enumLabels";
import { useTranslations } from "next-intl";

enum ActiveTab {
  Active = "Active",
  History = "History",
  Bulk = "Bulk",
}

const statusActiveOptions = (labels: EnumLabels) => withAllOption(
  [ReminderStatus.PENDING, ReminderStatus.QUEUED],
  labels.reminderStatus,
  labels.all(),
);

const statusHistoryOptions = (labels: EnumLabels) => withAllOption(
  [ReminderStatus.CANCELLED, ReminderStatus.FAILED, ReminderStatus.SENT],
  labels.reminderStatus,
  labels.all(),
);

function RemindersPageContent() {
  const t = useTranslations("Reminders");
  const timezone = useDisplayTimezone();
  const { stats, fetchStats } = useFetchRemindersStats();

  const [ activeTab, setActiveTab ] = useQueryState(
    QUERY_PARAMS.reminderTab,
    parseAsStringEnum(Object.values(ActiveTab)).withDefault(ActiveTab.Active),
  );
  const { range: dateFilter, setRange: setDateFilter } = useDateRangeFilter(
    QUERY_PARAMS.reminderDate,
  );
  const [ statusFilter, setStatusFilter ] = useQueryState(
    QUERY_PARAMS.reminderStatus,
    parseAsArrayOf(parseAsString).withDefault([]),
  );
  const [ patientId, setPatientId ] = useQueryState(
    QUERY_PARAMS.reminderPatientId,
    parseAsString.withDefault(""),
  );
  const { patient: filterPatient } = useFetchPatient(patientId || null);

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
  } = useListQueryState<ReminderOrderBy>({
    orderByOptions: REMINDER_SORT.orderBy,
    orderByDefault: REMINDER_SORT.orderBy[0],
    sortable: REMINDER_SORT.sortable,
  });

  const handleTabChange = (tab: ActiveTab) => {
    setActiveTab(tab);
    setPage(1);
    if (tab === ActiveTab.History) {
      setOrderBy(REMINDER_SORT.orderBy[3]);
      setOrder(SORT_DIRECTION.desc);
    } else if (tab === ActiveTab.Active) {
      setOrderBy(REMINDER_SORT.orderBy[0]);
      setOrder(SORT_DIRECTION.asc);
    }
  };

  const [ showCreate, setShowCreate ] = useState(false);
  const actions = useRef<EntityActions>(null);
  const {
    target: drawerTarget,
    close: closeDrawer,
    openAppointment,
    openPatient,
    openReminder,
  } = useDrawerNavigation();

  const filters = useMemo<FetchRemindersFilters>(
    () => {
      const tabDefault =
        activeTab === "Active"
          ? [ ReminderStatus.PENDING, ReminderStatus.QUEUED ]
          : activeTab === "History"
            ? [
              ReminderStatus.SENT,
              ReminderStatus.FAILED,
              ReminderStatus.CANCELLED,
            ]
            : undefined;
      return {
        status: statusFilter.length ? (statusFilter as ReminderStatus[]) : patientId ? undefined : tabDefault,
        patientId: patientId || undefined,
        page,
        pageSize: PAGE_SIZE,
        search: debouncedSearch.trim() || undefined,
        dateFrom: dateFilter?.[0] ? toUtcRangeFromLocalDay(dateFilter[0], timezone).dateFrom : undefined,
        dateTo: dateFilter?.[1] ? toUtcRangeFromLocalDay(dateFilter[1], timezone).dateTo : undefined,
        orderBy: orderBy as FetchRemindersFilters["orderBy"],
        order,
      };
    },
    [ page, debouncedSearch, activeTab, statusFilter, dateFilter, patientId, orderBy, order, timezone ],
  );

  const { reminders, loading, error, fetchReminders, total, totalPages } =
    useFetchReminders(filters);

  return (
    <>
      <PageLayout>
        <PageHeader
          title={t("title")}
          subtitle={todayString(timezone)}
          actions={
            <>
              <button
                onClick={() => {
                  fetchReminders();
                  fetchStats();
                }}
                className="btn-secondary"
              >
                <RefreshCw size={16} />
              </button>
              <button
                onClick={() => setShowCreate(true)}
                className="btn-primary btn-hero"
                data-testid="reminders-new-button"
              >
                {t("new")}
              </button>
            </>
          }
        />
        <div className="stats-grid">
          <StatCard
            label={t("active")}
            value={
              stats
                ? (stats.byStatus[ ReminderStatus.PENDING ] || 0) +
                  (stats.byStatus[ ReminderStatus.QUEUED ] || 0)
                : undefined
            }
            sub={t("thisMonth")}
            accent="var(--c-link)"
            icon={Send}
          />
          <StatCard
            label={t("sent")}
            value={stats ? stats.byStatus[ ReminderStatus.SENT ] || 0 : undefined}
            sub={t("thisMonth")}
            accent="var(--c-success)"
            icon={Megaphone}
          />
          <StatCard
            label={t("failed")}
            value={stats ? stats.byStatus[ ReminderStatus.FAILED ] || 0 : undefined}
            sub={t("thisMonth")}
            accent="var(--c-error)"
            icon={AlertTriangle}
          />
        </div>
        <ReminderTabs
          activeTab={activeTab}
          onTabChange={handleTabChange}
          stats={stats}
        />
        {activeTab !== "Bulk" && (
          <FilterBar
            {...searchProps}
            placeholder={t("search")}
            testId="reminders-search-input"
          />
        )}
        {error && activeTab !== "Bulk" && (
          <ErrorBanner
            msg={error}
            onRetry={() => {
              fetchReminders();
              fetchStats();
            }}
          />
        )}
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
        {activeTab === "Active" && (
          <ActiveRemindersTab
            reminders={reminders}
            loading={loading}
            hasError={!!error}
            page={page}
            total={total}
            totalPages={totalPages}
            setPage={setPage}
            setViewReminder={openReminder}
            setEditReminder={(r) => actions.current?.editReminder(r)}
            setCancelReminder={(r) => actions.current?.cancelReminder(r)}
            statusFilter={statusFilter}
            setStatusFilter={setStatusFilter}
            dateFilter={dateFilter}
            setDateFilter={setDateFilter}
            orderBy={orderBy}
            order={order}
            onSort={handleSort}
          />
        )}
        {activeTab === "History" && (
          <HistoryRemindersTab
            reminders={reminders}
            loading={loading}
            hasError={!!error}
            page={page}
            total={total}
            totalPages={totalPages}
            setPage={setPage}
            setViewReminder={openReminder}
            onRetry={async (id) => {
              const reminder = reminders.find((r) => r.id === id);
              if (reminder) await actions.current?.retryReminder(reminder);
            }}
            statusFilter={statusFilter}
            setStatusFilter={setStatusFilter}
            dateFilter={dateFilter}
            setDateFilter={setDateFilter}
            orderBy={orderBy}
            order={order}
            onSort={handleSort}
          />
        )}
        {activeTab === "Bulk" && <BulkTab />}
      </PageLayout>
      {showCreate && (
        <ReminderModal
          onClose={() => {
            setShowCreate(false);
            fetchReminders();
            fetchStats();
          }}
          onSaved={() => {
            fetchReminders();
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
          fetchReminders();
          fetchStats();
        }}
      />
    </>
  );
}

function relativeSendLabel(sendAt: string | undefined): string {
  return capitalize(fmtRelative(sendAt));
}

const reminderTitle = (r: Reminder) =>
  r.patient ? `${r.patient.name} ${r.patient.lastName}`.trim() : r.to;

function reminderCard(
  reminder: Reminder,
  timezone: string,
  labels: EnumLabels,
  onOpen: (r: Reminder) => void,
  extraLines: ReactNode[],
) {
  return (
    <DataCard
      key={reminder.id}
      testId={`reminder-card-${reminder.id}`}
      onOpen={() => onOpen(reminder)}
      title={reminderTitle(reminder)}
      aside={<ReminderStatusPill status={reminder.status} />}
      lines={[
        <span key="when" className="data-card__emph">
          {fmtDateTime(reminder.sendAt, timezone)}
        </span>,
        ...extraLines,
        <span key="channel">{labels.channel(reminder.channel)}</span>,
      ]}
    />
  );
}

function ActiveRemindersTab({
  reminders,
  loading,
  hasError,
  page,
  total,
  totalPages,
  setPage,
  setViewReminder,
  setEditReminder,
  setCancelReminder,
  statusFilter,
  setStatusFilter,
  dateFilter,
  setDateFilter,
  orderBy,
  order,
  onSort,
}: {
  reminders: Reminder[];
  loading: boolean;
  hasError: boolean;
  page: number;
  total: number;
  totalPages: number;
  setPage: (p: number) => void;
  setViewReminder: (r: Reminder) => void;
  setEditReminder: (r: Reminder) => void;
  setCancelReminder: (r: Reminder) => void;
  statusFilter: string[];
  setStatusFilter: (v: string[]) => void;
  dateFilter: DateRangeValue;
  setDateFilter: (v: DateRangeValue) => void;
  orderBy: string;
  order: "asc" | "desc";
  onSort: (sortKey: string) => void;
}) {
  const t = useTranslations("Reminders");
  const labels = useEnumLabels();
  const timezone = useDisplayTimezone();
  const columns = useMemo<ColumnDef[]>(
    () => [
      { label: t("recipient") },
      { label: t("channel") },
      {
        label: t("status"),
        sortKey: "status",
        filter: {
          kind: "enum",
          options: statusActiveOptions(labels),
          value: statusFilter,
          onChange: (v: string[]) => {
            setStatusFilter(v);
            setPage(1);
          },
          testId: "reminder-status-filter",
          triggerTestId: "reminder-status-filter-trigger",
        },
      },
      {
        label: t("scheduledFor"),
        sortKey: "sendAt",
        filter: {
          kind: "date-range",
          value: dateFilter,
          onChange: (range) => {
            setDateFilter(range);
            setPage(1);
          },
          testId: "reminder-date-range-filter",
          triggerTestId: "reminder-date-range-filter-trigger",
        },
      },
      { label: t("in") },
      { label: t("createdOn"), priority: "secondary" },
      { label: "", priority: "actions" },
    ],
    [statusFilter, dateFilter, setStatusFilter, setDateFilter, setPage, labels, t],
  );

  return (
    <DataTable
      columns={columns}
      rows={reminders}
      loading={loading}
      skeletonCount={4}
      testId="reminders-table"
      orderBy={orderBy}
      order={order}
      onSort={onSort}
      renderRow={(reminder) => (
        <tr
          key={reminder.id}
          className="table-row"
          onClick={() => setViewReminder(reminder)}
          data-testid={`reminder-row-${reminder.id}`}
        >
          <td className="td">
            <div className="td-name__primary">
              {reminder.patient?.name ?? "—"}{" "}
              {reminder.patient?.lastName ?? "—"}
            </div>
            <div className="td-name__secondary">{reminder.to}</div>
          </td>
          <td className="td td--date">{labels.channel(reminder.channel)}</td>
          <td className="td">
            <ReminderStatusPill status={reminder.status} />
          </td>
          <td className="td td--date">{fmtDateTime(reminder.sendAt, timezone)}</td>
          <td className="td td--date">{fmtRelative(reminder.sendAt)}</td>
          <td className="td td--subtle col--secondary">{fmtDateTime(reminder.createdAt, timezone)}</td>
          <td className="td col--actions" onClick={(e) => e.stopPropagation()}>
            <div className="td-actions">
              <button
                onClick={() => setEditReminder(reminder)}
                className="btn-action-edit"
                data-testid={`reminder-reschedule-button-${reminder.id}`}
              >
                {t("reschedule")}
              </button>
              <button
                onClick={() => setCancelReminder(reminder)}
                className="btn-action-delete"
                aria-label={t("cancel")}
                data-testid={`reminder-row-cancel-button-${reminder.id}`}
              >
                <ACTION_ICONS.close size={14} />
              </button>
            </div>
          </td>
        </tr>
      )}
      renderCard={(reminder) =>
        reminderCard(reminder, timezone, labels, setViewReminder, [
          <span key="rel">{relativeSendLabel(reminder.sendAt)}</span>,
        ])
      }
      emptyState={hasError ? undefined : (
        <EmptyState
          icon={STATUS_ICONS.bell}
          title={t("noActive")}
          sub={t("noActiveSub")}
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
        />
      }
    />
  );
}

function HistoryRemindersTab({
  reminders,
  loading,
  hasError,
  page,
  total,
  totalPages,
  setPage,
  setViewReminder,
  onRetry,
  statusFilter,
  setStatusFilter,
  dateFilter,
  setDateFilter,
  orderBy,
  order,
  onSort,
}: {
  reminders: Reminder[];
  loading: boolean;
  hasError: boolean;
  page: number;
  total: number;
  totalPages: number;
  setPage: (p: number) => void;
  setViewReminder: (r: Reminder) => void;
  onRetry: (id: string) => void;
  statusFilter: string[];
  setStatusFilter: (v: string[]) => void;
  dateFilter: DateRangeValue;
  setDateFilter: (v: DateRangeValue) => void;
  orderBy: string;
  order: "asc" | "desc";
  onSort: (sortKey: string) => void;
}) {
  const t = useTranslations("Reminders");
  const labels = useEnumLabels();
  const timezone = useDisplayTimezone();
  const reminderError = useReminderError();
  const columns = useMemo<ColumnDef[]>(
    () => [
      { label: t("recipient") },
      { label: t("channel") },
      {
        label: t("status"),
        sortKey: "status",
        filter: {
          kind: "enum",
          options: statusHistoryOptions(labels),
          value: statusFilter,
          onChange: (v: string[]) => {
            setStatusFilter(v);
            setPage(1);
          },
          testId: "reminder-status-filter",
          triggerTestId: "reminder-status-filter-trigger",
        },
      },
      {
        label: t("scheduledFor"),
        sortKey: "sendAt",
        filter: {
          kind: "date-range",
          value: dateFilter,
          onChange: (range) => {
            setDateFilter(range);
            setPage(1);
          },
          testId: "reminder-date-range-filter",
          triggerTestId: "reminder-date-range-filter-trigger",
        },
      },
      {
        label: t("lastUpdate"),
        sortKey: "updatedAt",
        priority: "secondary",
      },
      { label: t("messageId"), priority: "secondary" },
      { label: t("error") },
      { label: "", priority: "actions" },
    ],
    [statusFilter, dateFilter, setStatusFilter, setDateFilter, setPage, labels, t],
  );

  return (
    <DataTable
      columns={columns}
      rows={reminders}
      loading={loading}
      skeletonCount={5}
      testId="reminders-table"
      orderBy={orderBy}
      order={order}
      onSort={onSort}
      renderRow={(reminder) => (
        <tr
          key={reminder.id}
          className="table-row"
          onClick={() => setViewReminder(reminder)}
          data-testid={`reminder-row-${reminder.id}`}
        >
          <td className="td">
            <div className="td-name__primary">
              {reminder.patient?.name ?? "—"}{" "}
              {reminder.patient?.lastName ?? "—"}
            </div>
            <div className="td-name__secondary">{reminder.to}</div>
          </td>
          <td className="td td--date">{labels.channel(reminder.channel)}</td>
          <td className="td">
            <ReminderStatusPill status={reminder.status} />
          </td>
          <td className="td td--muted">{fmtDateTime(reminder.sendAt, timezone)}</td>
          <td className="td td--muted col--secondary">{fmtDateTime(reminder.updatedAt, timezone)}</td>
          <td className="td td--mono col--secondary">
            {reminder.messageId ? (
              <span title={reminder.messageId}>{reminder.messageId}</span>
            ) : (
              "—"
            )}
          </td>
          <td className="td td--error-cell">
            {reminderError(reminder) ? (
              <span className="td-error__text">{reminderError(reminder)}</span>
            ) : (
              <span className="td-error__empty">—</span>
            )}
          </td>
          <td className="td col--actions" onClick={(e) => e.stopPropagation()}>
            {reminder.status === ReminderStatus.FAILED && (
              <div className="td-actions">
                <button
                  onClick={() => onRetry(reminder.id)}
                  disabled={(reminder.retryCount ?? 0) > MAX_RETRIES}
                  title={(reminder.retryCount ?? 0) > MAX_RETRIES ? t("retriesExhausted") : undefined}
                  className="btn-action-edit"
                  data-testid={`reminder-row-retry-button-${reminder.id}`}
                >
                  <ACTION_ICONS.retry size={14} />
                </button>
              </div>
            )}
          </td>
        </tr>
      )}
      renderCard={(reminder) =>
        reminderCard(
          reminder,
          timezone,
          labels,
          setViewReminder,
          reminder.status === ReminderStatus.FAILED && reminderError(reminder)
            ? [<span key="error" style={{ color: "var(--c-error)" }}>{reminderError(reminder)}</span>]
            : [],
        )
      }
      emptyState={hasError ? undefined : (
        <EmptyState
          icon={STATUS_ICONS.clipboard}
          title={t("noHistory")}
          sub={t("noHistorySub")}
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
        />
      }
    />
  );
}

function BulkTab() {
  const t = useTranslations("Reminders");
  const { patients, loading: loadingPatients } = useFetchAllPatients();
  return (
    <div className="bulk-section fade-in">
      <div className="info-banner">
        <span className="bulk-info__icon">
          <Megaphone size={20} />
        </span>
        <div>
          <div className="bulk-info__title">{t("bulkTitle")}</div>
          <div className="bulk-info__desc">
            {t.rich("bulkDesc", { b: (chunks) => <strong>{chunks}</strong> })}
          </div>
        </div>
      </div>
      {loadingPatients ? (
        <div className="table-card" style={{ padding: 28 }}>
          <div className="patient-preview__detail">{t("loadingPatients")}</div>
        </div>
      ) : (
        <BulkSendWizard patients={patients} />
      )}
    </div>
  );
}

function ReminderTabs({
  activeTab,
  onTabChange,
}: {
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
  stats: ReturnType<typeof useFetchRemindersStats>[ "stats" ];
}) {
  const t = useTranslations("Reminders");
  return (
    <TabNav
      items={[
        { key: ActiveTab.Active, label: t("tabs.active") },
        { key: ActiveTab.History, label: t("tabs.history") },
        { key: ActiveTab.Bulk, label: t("tabs.bulk") },
      ]}
      active={activeTab}
      onSelect={(key) => onTabChange(key as ActiveTab)}
      testIdPrefix="reminders-tab"
    />
  );
}

export default function RemindersPage() {
  return (
    <Suspense>
      <RemindersPageContent />
    </Suspense>
  );
}
