"use client";
import { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { parseAsStringEnum, useQueryState } from "nuqs";
import { Inbox, RefreshCw } from "lucide-react";
import PageLayout from "@/src/components/PageLayout";
import { PageHeader } from "@/src/components/PageHeader";
import { TabNav } from "@/src/components/TabNav";
import { DataTable, DataTableFooter, type ColumnDef } from "@/src/components/DataTable";
import { DataCard } from "@/src/components/DataCard";
import { EmptyState } from "@/src/components/EmptyState";
import { ErrorBanner } from "@/src/components/Info/ErrorBanner";
import { RequestStatusPill } from "@/src/components/Info/RequestStatusPill";
import { RequestDrawer } from "@/src/components/Drawers/RequestDrawer";
import { useFetchBookingRequests } from "@/src/api/booking-requests/useFetchBookingRequests";
import { usePendingRequests } from "@/src/providers/PendingRequestsContext";
import { useDisplayTimezone } from "@/src/hooks/useDisplayTimezone";
import { fmtDateTime, fmtRelative, todayString } from "@/src/utils/TimeUtils";
import { PAGE_SIZE } from "@/src/utils/listQuery";
import type { BookingRequestTab } from "@/src/types/BookingRequest";
import { useTranslations } from "next-intl";

const TAB_KEYS: BookingRequestTab[] = [ "pending", "resolved", "expired" ];

function RequestsPageContent() {
  const t = useTranslations("Requests");
  const timezone = useDisplayTimezone();
  const { refetch: refetchCount } = usePendingRequests();
  const [ tab, setTab ] = useQueryState(
    "tab",
    parseAsStringEnum<BookingRequestTab>(TAB_KEYS).withDefault("pending"),
  );
  const [ page, setPage ] = useState(1);
  const [ openId, setOpenId ] = useState<string | null>(null);

  const filters = useMemo(() => ({ status: tab, page, pageSize: PAGE_SIZE }), [ tab, page ]);
  const { requests, total, totalPages, loading, error, fetchRequests } = useFetchBookingRequests(filters);

  const refresh = () => {
    void fetchRequests();
    void refetchCount();
  };

  const columns = useMemo<ColumnDef[]>(() => [
    { label: t("patient") },
    { label: t("requested") },
    { label: t("typeAndPlace") },
    ...(tab === "resolved" ? [ { label: t("status") } ] : []),
    tab === "pending"
      ? { label: t("expiresIn") }
      : { label: tab === "resolved" ? t("resolved") : t("expired"), priority: "secondary" as const },
  ], [ tab, t ]);

  return (
    <>
      <PageLayout>
        <PageHeader
          title={t("title")}
          subtitle={todayString(timezone)}
          actions={
            <button onClick={refresh} className="btn-secondary" aria-label={t("refresh")} data-testid="requests-refresh">
              <RefreshCw size={16} />
            </button>
          }
        />
        <TabNav
          items={TAB_KEYS.map((key) => ({ key, label: t(`tabs.${key}`) }))}
          active={tab}
          onSelect={(key) => { void setTab(key as BookingRequestTab); setPage(1); }}
          testIdPrefix="requests-tab"
        />
        {error && <ErrorBanner msg={error} onRetry={refresh} />}
        <DataTable
          columns={columns}
          rows={requests}
          loading={loading}
          skeletonCount={4}
          testId="requests-table"
          emptyState={error ? undefined : <EmptyState icon={Inbox} title={t(`empty.${tab}`)} sub={t(`empty.${tab}Sub`)} />}
          renderRow={(r) => (
            <tr key={r.id} className="table-row" onClick={() => setOpenId(r.id)} data-testid={`request-row-${r.id}`}>
              <td className="td">
                <div className="td-name__primary">{r.name} {r.lastName}</div>
                <div className="td-name__secondary">
                  {r.email ?? r.verifiedPhone}
                  {r.kind === "REVIEW" && t("reviewSuffix")}
                </div>
              </td>
              <td className="td td--date">{fmtDateTime(r.startAt, timezone)}</td>
              <td className="td">
                <div>{r.type.name}</div>
                <div className="td-name__secondary">{r.location.name}</div>
              </td>
              {tab === "resolved" && (
                <td className="td">
                  <RequestStatusPill status={r.status} />
                </td>
              )}
              {tab === "pending" ? (
                <td className="td td--date" title={fmtDateTime(r.holdExpiresAt, timezone)}>{fmtRelative(r.holdExpiresAt)}</td>
              ) : (
                <td className="td td--subtle col--secondary">{fmtDateTime(r.resolvedAt ?? r.holdExpiresAt, timezone)}</td>
              )}
            </tr>
          )}
          renderCard={(r) => (
            <DataCard
              key={r.id}
              testId={`request-card-${r.id}`}
              onOpen={() => setOpenId(r.id)}
              title={`${r.name} ${r.lastName}`}
              aside={<RequestStatusPill status={r.status} />}
              lines={[
                <span key="when" className="data-card__emph">{fmtDateTime(r.startAt, timezone)}</span>,
                <span key="type">{r.type.name} · {r.location.name}</span>,
                <span key="received">{t("received", { date: fmtDateTime(r.createdAt, timezone) })}</span>,
                tab === "pending"
                  ? <span key="end">{t("expiresWhen", { when: fmtRelative(r.holdExpiresAt) })}</span>
                  : <span key="end">{tab === "resolved" ? t("resolved") : t("expired")} {fmtDateTime(r.resolvedAt ?? r.holdExpiresAt, timezone)}</span>,
              ]}
              badges={r.kind === "REVIEW" ? <span className="pill">{t("reviewBadge")}</span> : undefined}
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
      {openId && (
        <RequestDrawer key={openId} requestId={openId} onClose={() => setOpenId(null)} onResolved={refresh} />
      )}
    </>
  );
}

export default function RequestsPage() {
  const { enabled } = usePendingRequests();
  const router = useRouter();

  // VIEWERs have no inbox (the API answers 403): send them home instead.
  useEffect(() => {
    if (!enabled) router.replace("/dashboard");
  }, [ enabled, router ]);

  if (!enabled) return null;
  return (
    <Suspense fallback={null}>
      <RequestsPageContent />
    </Suspense>
  );
}
