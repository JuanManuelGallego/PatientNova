import { useFetchAuditLogs } from "@/src/api/audit-logs/useFetchAuditLogs";
import { AuditLog, EntityType, ActionType, ActionSource, FetchAuditLogsFilters } from "@/src/types/AuditLog";
import { ActionLabel, EntityTypeLabel } from "@/src/components/Info/AuditLabels";
import { SelectOption } from "@/src/components/CustomSelect";
import {
  DataTable,
  DataTableFooter,
  ColumnDef,
} from "@/src/components/DataTable";
import { DataCard } from "@/src/components/DataCard";
import { EmptyState } from "@/src/components/EmptyState";
import { AuditDrawer } from "@/src/components/Drawers/AuditDrawer";
import { FilterBar } from "@/src/components/FilterBar";
import { useDelayedLoading } from "@/src/hooks/useDelayedLoading";
import { fmtTimestamp } from "@/src/utils/TimeUtils";
import { ACTION_ICONS } from "@/src/config/icons";
import { useMemo, useState } from "react";
import {
  useQueryState,
  parseAsString,
  parseAsArrayOf,
} from "nuqs";
import { Clock } from "lucide-react";
import { useListQueryState } from "@/src/hooks/useListQueryState";
import { useDateRangeFilter } from "@/src/hooks/useDateRangeFilter";
import { PageHeader } from "@/src/components/PageHeader";
import { withAllOption } from "@/src/utils/options";
import {
  PAGE_SIZE,
  QUERY_PARAMS,
  AUDIT_SORT,
  SORT_DIRECTION,
  type AuditOrderBy,
} from "@/src/utils/listQuery";
import { toUtcRangeFromLocalDay } from "@/src/components/Calendar/constants";
import { useDisplayTimezone } from "@/src/hooks/useDisplayTimezone";
import { useEnumLabels, type EnumLabels } from "@/src/i18n/enumLabels";

const entityOptions = (labels: EnumLabels): SelectOption[] => withAllOption(
  Object.values(EntityType),
  labels.entityType,
  labels.all(),
);

const sourceOptions = (labels: EnumLabels): SelectOption[] => withAllOption(
  Object.values(ActionSource),
  labels.actionSource,
  labels.all(),
);

const ACTION_SOURCES = new Set<string>(Object.values(ActionSource));
const isActionSource = (value: string): value is ActionSource => ACTION_SOURCES.has(value);

const actionOptions = (labels: EnumLabels): SelectOption[] => withAllOption(
  Object.values(ActionType),
  labels.actionType,
  labels.all(),
);

export function AuditLogsView() {
  const labels = useEnumLabels();
  const timezone = useDisplayTimezone();
  const [viewLog, setViewLog] = useState<AuditLog | null>(null);
  const [entityType, setEntityType] = useQueryState(QUERY_PARAMS.auditEntityType, parseAsArrayOf(parseAsString).withDefault([]));
  const [actionType, setActionType] = useQueryState(QUERY_PARAMS.auditActionType, parseAsArrayOf(parseAsString).withDefault([]));
  const { range: dateFilter, setRange: setDateFilter } = useDateRangeFilter(QUERY_PARAMS.auditDate);
  const [entityId, setEntityId] = useQueryState(QUERY_PARAMS.auditEntityId, parseAsString.withDefault(""));
  const [source, setSource] = useQueryState(QUERY_PARAMS.auditSource, parseAsArrayOf(parseAsString).withDefault([]));
  const [portalPatientId, setPortalPatientId] = useQueryState(QUERY_PARAMS.auditPortalPatientId, parseAsString.withDefault(""));

  const {
    page,
    setPage,
    debouncedSearch,
    orderBy,
    order,
    handleSort,
    searchProps,
  } = useListQueryState<AuditOrderBy>({
    orderByOptions: AUDIT_SORT.orderBy,
    orderByDefault: AUDIT_SORT.orderBy[0],
    sortable: AUDIT_SORT.sortable,
    orderDefault: SORT_DIRECTION.desc,
  });

  const validSources = useMemo(() => source.filter(isActionSource), [source]);

  const filters = useMemo<FetchAuditLogsFilters>(
    () => {
      return {
      entityType: entityType.length ? (entityType as EntityType[]) : undefined,
      entityId: entityId.trim() || undefined,
      actionType: actionType.length ? (actionType as ActionType[]) : undefined,
      source: validSources.length ? validSources : undefined,
      portalPatientId: portalPatientId.trim() || undefined,
      search: debouncedSearch.trim() || undefined,
      dateFrom: dateFilter?.[0] ? toUtcRangeFromLocalDay(dateFilter[0], timezone).dateFrom : undefined,
      dateTo: dateFilter?.[1] ? toUtcRangeFromLocalDay(dateFilter[1], timezone).dateTo : undefined,
      page,
      pageSize: PAGE_SIZE,
      orderBy: orderBy as FetchAuditLogsFilters["orderBy"],
      order,
      };
    },
    [entityType, entityId, actionType, validSources, portalPatientId, debouncedSearch, dateFilter, page, orderBy, order, timezone],
  );

  const columns = useMemo<ColumnDef[]>(
    () => [
      {
        label: "Acción",
        sortKey: "actionType",
        filter: {
          kind: "enum",
          options: actionOptions(labels),
          value: actionType,
          onChange: (v: string[]) => { setActionType(v); setPage(1); },
          testId: "audit-action-filter",
          triggerTestId: "audit-action-filter-trigger",
        },
      },
      {
        label: "Entidad",
        sortKey: "entityType",
        filter: {
          kind: "enum",
          options: entityOptions(labels),
          value: entityType,
          onChange: (v: string[]) => { setEntityType(v); setPage(1); },
          testId: "audit-entity-filter",
          triggerTestId: "audit-entity-filter-trigger",
        },
      },
      { label: "Descripción" },
      {
        label: "Origen",
        priority: "secondary",
        filter: {
          kind: "enum",
          options: sourceOptions(labels),
          value: source,
          onChange: (v: string[]) => { setSource(v); setPage(1); },
          testId: "audit-source-filter",
          triggerTestId: "audit-source-filter-trigger",
        },
      },
      {
        label: "Fecha",
        sortKey: "eventTimeUtc",
        filter: {
          kind: "date-range",
          value: dateFilter,
          onChange: (range) => { setDateFilter(range); setPage(1); },
          testId: "audit-date-range-filter",
          triggerTestId: "audit-date-range-filter-trigger",
        },
      },
    ],
    [actionType, entityType, source, dateFilter, setActionType, setEntityType, setSource, setDateFilter, setPage, labels],
  );

  const { auditLogs, loading, error, fetchAuditLogs, totalPages, total } = useFetchAuditLogs(filters);
  const showSpinner = useDelayedLoading(loading);

  return (
    <div>
      <PageHeader
        title="Actividad"
        subtitle="Historial de acciones realizadas en el sistema"
        actions={
          <button
            onClick={() => fetchAuditLogs()}
            className="btn-secondary btn-secondary--sm"
            title="Actualizar"
            aria-label="Actualizar actividad"
            data-testid="audit-refresh-button"
          >
            <ACTION_ICONS.retry size={14} className={loading ? "animate-spin" : ""} />
          </button>
        }
      />

      <FilterBar
        {...searchProps}
        placeholder="Buscar por actor, descripción o entidad…"
        testId="audit-search-input"
      />
      {(entityId || portalPatientId) && (
        <div style={{ marginBottom: 20, display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          {entityId && (
            <button
              onClick={() => { setEntityId(""); setPage(1); }}
              className="btn-secondary btn-secondary--sm"
              style={{ display: "flex", alignItems: "center", gap: 6 }}
            >
              <ACTION_ICONS.close size={12} /> Entidad
            </button>
          )}
          {portalPatientId && (
            <>
              <button
                onClick={() => { setPortalPatientId(""); setPage(1); }}
                className="btn-secondary btn-secondary--sm"
                style={{ display: "flex", alignItems: "center", gap: 6 }}
                data-testid="audit-portal-patient-chip"
              >
                <ACTION_ICONS.close size={12} /> Paciente
              </button>
              <span className="form-input-hint">
                Actividad en el portal de este paciente; los ingresos y solicitudes se buscan por su correo actual.
              </span>
            </>
          )}
        </div>
      )}

      {error && (
        <div className="error-inline" style={{ marginBottom: 16 }}>
          {error}
        </div>
      )}

        <DataTable
          columns={columns}
          rows={auditLogs}
          loading={showSpinner}
          skeletonCount={5}
          testId="audit-table"
          orderBy={orderBy}
          order={order}
          onSort={handleSort}
          total={total}
        renderRow={(log) => (
          <tr key={log.id} className="table-row" onClick={() => setViewLog(log)} data-testid={`audit-row-${log.id}`}>
            <td className="td td--date"><ActionLabel action={log.actionType} /></td>
            <td className="td td--date"><EntityTypeLabel entityType={log.entityType} /></td>
            <td className="td td--date td--wrap">{log.description}</td>
            <td className="td td--date col--secondary">{labels.actionSource(log.source)}</td>
            <td className="td td--date">{fmtTimestamp(log.eventTimeUtc, timezone)}</td>
          </tr>
        )}
        renderCard={(log) => (
          <DataCard
            key={log.id}
            testId={`audit-card-${log.id}`}
            onOpen={() => setViewLog(log)}
            title={<ActionLabel action={log.actionType} />}
            aside={<EntityTypeLabel entityType={log.entityType} />}
            lines={[
              <span key="actor">{log.actorDisplayName}</span>,
              <span key="when" className="data-card__emph">{fmtTimestamp(log.eventTimeUtc, timezone)}</span>,
              <span key="desc">{log.description}</span>,
            ]}
          />
        )}
        emptyState={error ? undefined : (
          <EmptyState
            icon={Clock}
            title="Sin registros de actividad"
            sub="Las acciones realizadas en el sistema aparecerán aquí."
          />
        )}
        footer={
          <DataTableFooter
            page={page}
            total={total}
            totalPages={totalPages}
            pageSize={PAGE_SIZE}
            label="registros"
            onPageChange={setPage}
            testIdPrefix="audit-pagination"
          />
        }
      />
      {viewLog && <AuditDrawer log={viewLog} onClose={() => setViewLog(null)} />}
    </div>
  );
}
