"use client";
import { useRef, useState, useMemo, Suspense } from "react";
import { useQueryState, parseAsStringEnum } from "nuqs";

import PageLayout from "@/src/components/PageLayout";
import { PageHeader } from "@/src/components/PageHeader";
import {
  FetchPatientsFilters,
  Patient,
  PatientStatus,
} from "@/src/types/Patient";
import { getAvatarColor, getInitials } from "@/src/utils/AvatarHelper";
import { StatCard } from "@/src/components/Info/StatCard";
import { ErrorBanner } from "@/src/components/Info/ErrorBanner";
import { ChannelPill } from "@/src/components/Info/ChannelPill";
import {
  DataCard,
  DataTable,
  DataTableFooter,
  ColumnDef,
} from "@/src/components/DataTable";
import { TabNav } from "@/src/components/TabNav";
import { PatientModal } from "@/src/components/Modals/PatientModal";
import { Channel } from "@/src/types/Reminder";
import { useFetchPatients } from "@/src/api/patients/useFetchPatients";
import { DrawerHost, EntityActions } from "@/src/components/Drawers/DrawerHost";
import { ACTION_ICONS, CHANNEL_ICONS, STATUS_ICONS } from "@/src/config/icons";
import { Users, UserCheck, UserX, RefreshCw } from "lucide-react";
import { EmptyState } from "@/src/components/EmptyState";
import { useFetchPatientsStats } from "@/src/api/patients/useFetchPatientsStats";
import { FilterBar } from "@/src/components/FilterBar";
import { todayString } from "@/src/utils/TimeUtils";
import { useListQueryState } from "@/src/hooks/useListQueryState";
import {
  PAGE_SIZE,
  QUERY_PARAMS,
  PATIENT_SORT,
  SORT_DIRECTION,
  type PatientOrderBy,
} from "@/src/utils/listQuery";
import { useDrawerNavigation } from "@/src/hooks/useDrawerNavigation";
import { useDisplayTimezone } from "@/src/hooks/useDisplayTimezone";
import { useFormatLocale } from "@/src/i18n/LanguageProvider";
import { useTranslations } from "next-intl";

enum PatientTab {
  Active = "active",
  Inactive = "inactive",
}

function PatientContactLine({ patient }: { patient: Patient }) {
  const t = useTranslations("Patients");
  if (patient.email) {
    return (
      <>
        <CHANNEL_ICONS.EMAIL size={14} aria-hidden="true" />
        {patient.email}
      </>
    );
  }
  if (patient.whatsappNumber) {
    return (
      <>
        <CHANNEL_ICONS.WHATSAPP size={14} aria-hidden="true" />
        {patient.whatsappNumber}
      </>
    );
  }
  if (patient.smsNumber) {
    return (
      <>
        <CHANNEL_ICONS.SMS size={14} aria-hidden="true" />
        {patient.smsNumber}
      </>
    );
  }
  return <>{t("noContact")}</>;
}

function PatientsPageContent() {
  const t = useTranslations("Patients");
  const timezone = useDisplayTimezone();
  const locale = useFormatLocale();
  const { stats, fetchStats } = useFetchPatientsStats();

  const [activeTab, setActiveTab] = useQueryState(
    QUERY_PARAMS.patientTab,
    parseAsStringEnum(Object.values(PatientTab)).withDefault(PatientTab.Active),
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
  } = useListQueryState<PatientOrderBy>({
    orderByOptions: PATIENT_SORT.orderBy,
    orderByDefault: PATIENT_SORT.orderBy[0],
    sortable: PATIENT_SORT.sortable,
  });

  const handleTabChange = (tab: PatientTab) => {
    setActiveTab(tab);
    setPage(1);
    if (tab === PatientTab.Inactive) {
      setOrderBy(PATIENT_SORT.orderBy[2]);
      setOrder(SORT_DIRECTION.desc);
    } else {
      setOrderBy(PATIENT_SORT.orderBy[0]);
      setOrder(SORT_DIRECTION.asc);
    }
  };

  const [showCreate, setShowCreate] = useState(false);
  const actions = useRef<EntityActions>(null);
  const {
    target: drawerTarget,
    close: closeDrawer,
    openAppointment,
    openPatient,
    openReminder,
  } = useDrawerNavigation();

  const filters = useMemo<FetchPatientsFilters>(
    () => {
      const tabDefault =
        activeTab === PatientTab.Active
          ? [PatientStatus.ACTIVE]
          : [PatientStatus.INACTIVE];
      return {
        search: debouncedSearch,
        status: tabDefault,
        page,
        pageSize: PAGE_SIZE,
        orderBy: orderBy as FetchPatientsFilters["orderBy"],
        order,
      };
    },
    [debouncedSearch, activeTab, page, orderBy, order],
  );

  const { patients, loading, error, fetchPatients, total, totalPages } =
    useFetchPatients(filters);

  const columns = useMemo<ColumnDef[]>(
    () => [
      {
        label: t("patient"),
        sortKey: "name",
      },
      { label: t("email") },
      { label: t("whatsapp") },
      { label: t("sms"), priority: "secondary" },
      {
        label: t("registered"),
        sortKey: "createdAt",
        priority: "secondary",
      },
      { label: "", priority: "actions" },
    ],
    [t],
  );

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
                  fetchPatients();
                  fetchStats();
                }}
                className="btn-secondary"
              >
                <RefreshCw size={16} />
              </button>
              <button
                onClick={() => setShowCreate(true)}
                className="btn-primary btn-hero"
                data-testid="patients-new-button"
              >
                {t("new")}
              </button>
            </>
          }
        />
        <div className="stats-grid">
          <StatCard
            label={t("total")}
            value={stats?.total}
            sub={t("totalSub")}
            accent="var(--c-brand)"
            icon={Users}
          />
          <StatCard
            label={t("active")}
            value={stats ? (stats.byStatus[PatientStatus.ACTIVE] ?? 0) : undefined}
            sub={t("activeSub")}
            accent="var(--c-success)"
            icon={UserCheck}
          />
          <StatCard
            label={t("inactive")}
            value={stats ? (stats.byStatus[PatientStatus.INACTIVE] ?? 0) : undefined}
            sub={t("inactiveSub")}
            accent="var(--c-warning)"
            icon={UserX}
          />
        </div>
        <TabNav
          items={[
            { key: PatientTab.Active, label: t("active") },
            { key: PatientTab.Inactive, label: t("inactive") },
          ]}
          active={activeTab}
          onSelect={(key) => handleTabChange(key as PatientTab)}
          testIdPrefix="patients-tab"
        />
        <FilterBar
          {...searchProps}
          placeholder={t("search")}
        />
        {error && <ErrorBanner msg={error} onRetry={fetchPatients} />}
        <DataTable
          columns={columns}
          rows={patients}
          loading={loading}
          skeletonCount={5}
          testId="patients-table"
          orderBy={orderBy}
          order={order}
          onSort={handleSort}
          total={total}
          renderRow={(p) => {
            const isActive = p.status === PatientStatus.ACTIVE;
            return (
            <tr
              onClick={() => openPatient(p)}
              key={p.id}
              className="table-row"
              data-testid={`patient-row-${p.id}`}
            >
              <td className="td">
                <div className="td-identity">
                  <div
                    className="avatar avatar--md"
                    style={{ background: getAvatarColor(p.id) }}
                  >
                    {getInitials(p.name, p.lastName)}
                  </div>
                  <div className="td-name__primary">
                    {p.name} {p.lastName}
                  </div>
                </div>
              </td>
              <td className="td td--date">
                {p.email ? (
                  <a href={`mailto:${p.email}`} className="td-email-link">
                    {p.email}
                  </a>
                ) : (
                  <span className="td-email-empty">
                    <span className="td-email-empty__dash">—</span>
                  </span>
                )}
              </td>
              <td className="td">
                <ChannelPill type={Channel.WHATSAPP} value={p.whatsappNumber} />
              </td>
              <td className="td col--secondary">
                <ChannelPill type={Channel.SMS} value={p.smsNumber} />
              </td>
              <td className="td td--muted td--nowrap col--secondary">
                {new Date(p.createdAt).toLocaleDateString(locale, {
                  timeZone: timezone,
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                })}
              </td>
              <td className="td col--actions" onClick={(e) => e.stopPropagation()}>
                <div className="td-actions">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      actions.current?.editPatient(p);
                    }}
                    className="btn-action-edit"
                    data-testid={`patient-edit-button-${p.id}`}
                  >
                    {t("edit")}
                  </button>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      actions.current?.togglePatient(p);
                    }}
                    className={isActive ? "btn-action-delete" : "btn-action-activate"}
                    data-testid={`patient-delete-button-${p.id}`}
                    title={isActive ? t("deactivate") : t("reactivate")}
                    aria-label={isActive ? t("deactivate") : t("reactivate")}
                  >
                    {isActive ? (
                      <ACTION_ICONS.cancel size={14} aria-hidden="true" />
                    ) : (
                      <ACTION_ICONS.retry size={14} />
                    )}
                  </button>
                </div>
              </td>
            </tr>
          );
          }}
          renderCard={(p) => (
            <DataCard
              key={p.id}
              testId={`patient-card-${p.id}`}
              onOpen={() => openPatient(p)}
              leading={
                <span
                  className="avatar avatar--md"
                  style={{ background: getAvatarColor(p.id) }}
                  aria-hidden="true"
                >
                  {getInitials(p.name, p.lastName)}
                </span>
              }
              title={`${p.name} ${p.lastName}`}
              lines={[<PatientContactLine key="contact" patient={p} />]}
            />
          )}
          emptyState={error ? undefined : (
            <EmptyState
              icon={STATUS_ICONS.search}
              title={
                searchProps.value
                  ? t("noResults")
                  : t("noPatients")
              }
              sub={
                searchProps.value
                  ? t("noResultsSub")
                  : t("noPatientsSub")
              }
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
      </PageLayout>
      {showCreate && (
        <PatientModal
          onClose={() => setShowCreate(false)}
          onSaved={() => {
            fetchPatients();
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
          fetchPatients();
          fetchStats();
        }}
      />
    </>
  );
}

export default function PatientsPage() {
  return (
    <Suspense>
      <PatientsPageContent />
    </Suspense>
  );
}
