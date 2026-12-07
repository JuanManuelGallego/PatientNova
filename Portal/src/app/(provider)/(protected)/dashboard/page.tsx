"use client";
import Link from "next/link";

import { useMemo, useState } from "react";
import { AppointmentModal } from "@/src/components/Modals/AppointmentModal";
import { useFetchAppointmentsStats } from "@/src/api/appointments/useFetchAppointmentsStats";
import { useFetchAppointments } from "@/src/api/appointments/useFetchAppointments";
import { useFetchRemindersStats } from "@/src/api/reminders/useFetchRemindersStats";
import { useFetchPatientsStats } from "@/src/api/patients/useFetchPatientsStats";
import PageLayout from "@/src/components/PageLayout";
import { PageHeader } from "@/src/components/PageHeader";
import { InstallHint } from "@/src/components/Info/InstallHint";
import { StatCard } from "@/src/components/Info/StatCard";
import { PendingRequestsCard } from "@/src/components/Dashboard/PendingRequestsCard";
import { PatientStatus } from "@/src/types/Patient";
import { getInitials, getAvatarColor } from "@/src/utils/AvatarHelper";
import { fmtDateTime, todayFormattedString, todayString, zonedDateTimeParts } from "@/src/utils/TimeUtils";
import { AppointmentStatusPill } from "@/src/components/Info/StatusPill";
import { useAuthContext } from "@/src/providers/AuthContext";
import {
  Users,
  FileText,
  CalendarDays,
  Bell,
  ClipboardList,
  Settings,
  CalendarCheck,
  DollarSign,
  AlertCircle,
} from "lucide-react";
import { DETAIL_ICONS } from "@/src/config/icons";
import { PatientModal } from "@/src/components/Modals/PatientModal";
import { ReminderStatus } from "@/src/types/Reminder";
import { toUtcRangeFromLocalDay } from "@/src/components/Calendar/constants";
import { useDisplayTimezone } from "@/src/hooks/useDisplayTimezone";
import { settingsHref } from "@/src/config/navigation";
import { fmtMoney } from "@/src/utils/money";
import { useTranslations } from "next-intl";

export default function DashboardPage() {
  const t = useTranslations("Dashboard");
  const timezone = useDisplayTimezone();
  const { stats: patientStats, loading: loadingPatientStats } =
    useFetchPatientsStats();
  const { stats: apptStats, loading: loadingApptStats } =
    useFetchAppointmentsStats();
  const { stats: reminderStats, loading: loadingReminderStats } =
    useFetchRemindersStats();
  const { user } = useAuthContext();

  const [ showApptModal, setShowApptModal ] = useState(false);
  const [ showPatientModal, setShowPatientModal ] = useState(false);

  const todayFilters = useMemo(() => {
    const { dateFrom, dateTo } = toUtcRangeFromLocalDay(todayFormattedString(timezone), timezone);
    return {
      dateFrom,
      dateTo,
      page: 1,
      pageSize: 5,
      orderBy: "startAt" as const,
      order: "asc" as const,
    };
  }, [ timezone ]);
  const { appointments: todayAppts, loading: loadingAppts } =
    useFetchAppointments(todayFilters);

  const statsLoading =
    loadingPatientStats || loadingApptStats || loadingReminderStats;
  const pendingReminders = reminderStats
    ? (reminderStats.byStatus[ ReminderStatus.PENDING ] ?? 0) +
      (reminderStats.byStatus[ ReminderStatus.QUEUED ] ?? 0)
    : undefined;

  return (
    <PageLayout>
      <PageHeader title={t("title")} subtitle={todayString(timezone)} />
      <InstallHint />
      <div className="dash-welcome fade-in">
        <div className="dash-welcome__text">
          <span className="dash-welcome__greeting">
            {(() => {
              const h = zonedDateTimeParts(new Date(), timezone).hour;
              return h < 12
                ? t("morning")
                : h < 19
                  ? t("afternoon")
                  : t("evening");
            })()}
            , {user?.displayName}{" "}
          </span>
        </div>
        <div className="dash-welcome__actions">
          <button
            className="btn-primary btn-hero"
            onClick={() => setShowApptModal(true)}
            data-testid="dashboard-new-appointment-button"
          >
            {t("newAppointment")}
          </button>
          <button
            className="btn-primary btn-hero"
            onClick={() => setShowPatientModal(true)}
            data-testid="dashboard-new-patient-button"
          >
            {t("newPatient")}
          </button>
        </div>
      </div>
      <div className="stats-grid fade-in">
        {statsLoading ? (
          [ 1, 2, 3, 4, 5 ].map((i) => (
            <div key={i} className="stat-card" style={{ minHeight: 90 }}>
              <div className="stat-card__inner">
                <div className="dash-skeleton-row">
                  <div className="skeleton-bar" style={{ width: "60%" }} />
                </div>
                <div className="dash-skeleton-row">
                  <div className="skeleton-bar" style={{ width: "40%" }} />
                </div>
              </div>
            </div>
          ))
        ) : (
          <>
            <StatCard
              label={t("todayAppointments")}
              value={apptStats?.todayCount}
              sub={t("scheduled")}
              accent="var(--c-brand-accent)"
              icon={CalendarCheck}
            />
            <StatCard
              label={t("patients")}
              value={patientStats?.total}
              sub={patientStats ? t("activeCount", { count: patientStats.byStatus[ PatientStatus.ACTIVE ] ?? 0 }) : "—"}
              accent="var(--c-brand)"
              icon={Users}
            />
            <StatCard
              label={t("reminders")}
              value={pendingReminders}
              sub={t("pendingThisMonth")}
              accent="var(--c-link)"
              icon={Bell}
            />
            <StatCard
              label={t("unpaid")}
              value={apptStats?.unpaidCount}
              sub={apptStats ? fmtMoney(apptStats.unpaidRevenue) : "—"}
              accent="var(--c-error)"
              icon={AlertCircle}
            />
            <StatCard
              label={t("revenue")}
              value={apptStats ? fmtMoney(apptStats.paidRevenueThisMonth) : undefined}
              sub={t("collectedThisMonth")}
              accent="var(--c-success)"
              icon={DollarSign}
            />
          </>
        )}
      </div>
      <div className="dash-grid fade-in">
        <div className="dash-card">
          <div className="dash-card__header">
            <div>
              <h2 className="dash-card__title">{t("today")}</h2>
              <p className="dash-card__sub">
                {t("todayScheduled", { count: apptStats ? apptStats.todayCount : "—" })}
              </p>
            </div>
            <Link href="/appointments" className="dash-card__link">
              {t("seeAll")}
            </Link>
          </div>
          <div className="dash-card__body">
            {loadingAppts ? (
              <div className="dash-skeleton-list">
                {[ 1, 2, 3 ].map((i) => (
                  <div key={i} className="dash-skeleton-row">
                    <div className="skeleton-bar" style={{ width: "100%" }} />
                  </div>
                ))}
              </div>
            ) : todayAppts.length === 0 ? (
              <div className="dash-empty">
                <span
                  className="dash-empty__icon"
                  role="img"
                  aria-label={t("calendar")}
                >
                  <CalendarCheck size={24} />
                </span>
                <span className="dash-empty__text">{t("noAppointmentsToday")}</span>
              </div>
            ) : (
              <div className="dash-list">
                {todayAppts.map((a) => (
                  <Link
                    key={a.id}
                    href="/appointments"
                    className="dash-list-item dash-list-item-link"
                  >
                    <div className="dash-list-item__left">
                      <div
                        className="avatar avatar--sm"
                        style={{ background: getAvatarColor(a.patient.id) }}
                      >
                        {getInitials(a.patient.name, a.patient.lastName)}
                      </div>
                      <div>
                        <div className="dash-list-item__name">
                          {a.patient.name} {a.patient.lastName}
                        </div>
                        <div className="dash-list-item__meta">
                          {a.appointmentType?.name} · {fmtDateTime(a.startAt, timezone)}
                        </div>
                      </div>
                    </div>
                    <div className="dash-list-item__right">
                      <div
                        className="location-label"
                      >
                        <DETAIL_ICONS.mapPin
                          size={13}
                          style={{ color: a.appointmentLocation.color || "var(--c-gray-400)" }}
                          aria-hidden="true"
                        />
                        {a.appointmentLocation.name}
                      </div>
                      <AppointmentStatusPill status={a.status} />
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>
        <PendingRequestsCard />
      </div>
      <div className="dash-quick-nav fade-in">
        <h3 className="dash-section-title">{t("quickAccess")}</h3>
        <div className="dash-nav-grid">
          {[
            {
              href: "/patients",
              Icon: Users,
              label: t("patients"),
              desc: t("registered", { count: patientStats ? patientStats.total : "—" }),
              accent: "var(--c-brand)",
            },
            {
              href: "/appointments",
              Icon: FileText,
              label: t("appointments"),
              desc: t("totalAppointments", { count: apptStats ? apptStats.total : "—" }),
              accent: "var(--c-brand-accent)",
            },
            {
              href: "/calendar",
              Icon: CalendarDays,
              label: t("calendarLabel"),
              desc: t("monthView"),
              accent: "var(--c-success)",
            },
            {
              href: "/reminders",
              Icon: Bell,
              label: t("reminders"),
              desc: t("scheduledThisMonth", { count: reminderStats ? reminderStats.total : "—" }),
              accent: "var(--c-link)",
            },
            {
              href: "/medical-records",
              Icon: ClipboardList,
              label: t("records"),
              desc: t("recordsDesc"),
              accent: "var(--c-warning)",
            },
            {
              href: settingsHref("account"),
              Icon: Settings,
              label: t("settings"),
              desc: t("settingsDesc"),
              accent: "var(--c-gray-500)",
            },
          ].map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="dash-nav-card dash-list-item-link"
            >
              <span
                className="card-icon-tile dash-nav-card__icon"
                style={{ color: item.accent }}
                role="img"
                aria-label={item.label}
              >
                <item.Icon size={22} />
              </span>
              <div>
                <div className="dash-nav-card__label">{item.label}</div>
                <div className="dash-nav-card__desc">{item.desc}</div>
              </div>
            </Link>
          ))}
        </div>
      </div>
      {showApptModal && (
        <AppointmentModal
          onClose={() => setShowApptModal(false)}
          onSaved={() => setShowApptModal(false)}
        />
      )}
      {showPatientModal && (
        <PatientModal
          onClose={() => setShowPatientModal(false)}
          onSaved={() => setShowPatientModal(false)}
        />
      )}
    </PageLayout>
  );
}
