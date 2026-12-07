"use client";

import { useState } from "react";
import { activityHref } from "@/src/config/navigation";
import { OverlayLink } from "@/src/components/OverlayLink";
import { Inbox } from "lucide-react";
import { DrawerShell, DrawerState, Row, Section } from "@/src/components/Drawers/DrawerUtils";
import { ConfirmDialog } from "@/src/components/Modals/ConfirmDialog";
import { RequestStatusPill } from "@/src/components/Info/RequestStatusPill";
import { useFetchBookingRequest } from "@/src/api/booking-requests/useFetchBookingRequest";
import { useResolveBookingRequest } from "@/src/api/booking-requests/useResolveBookingRequest";
import { useDisplayTimezone } from "@/src/hooks/useDisplayTimezone";
import { fmtDate, fmtDateTime, fmtTime } from "@/src/utils/TimeUtils";
import { DETAIL_ICONS, STATUS_ICONS } from "@/src/config/icons";
import type { BookingRequestDetail, RequestCandidate } from "@/src/types/BookingRequest";
import { CustomSelect } from "@/src/components/CustomSelect";
import { useFetchPatientTypes } from "@/src/api/patient-types/useFetchPatientTypes";
import { useTranslations } from "next-intl";

/** `null` = no explicit choice: reuse the contact's single match or create a new patient. */
type PatientChoice = string | null;

function candidateName(c: RequestCandidate) {
  return `${c.name} ${c.lastName}`;
}

const isPhoneRequest = (request: BookingRequestDetail) => !!request.verifiedPhone;

function defaultMatch(request: BookingRequestDetail): RequestCandidate | undefined {
  const active = request.candidates.filter((c) => !c.isDeleted);
  if (!isPhoneRequest(request)) return active[ 0 ];
  const trusted = active.filter((c) => !c.unverifiedMatch);
  return trusted.length === 1 ? trusted[ 0 ] : undefined;
}

type RequestTranslator = ReturnType<typeof useTranslations<"Drawers.request">>;

function reusedOutcome(t: RequestTranslator, c: RequestCandidate): string {
  const name = candidateName(c);
  if (c.status === "INACTIVE") return t("reactivates", { name });
  if (c.unverifiedMatch) return t("verifies", { name });
  return t("reuses", { name });
}

/** What approving will do with the patient record, in the provider's words. */
function approvalOutcome(t: RequestTranslator, request: BookingRequestDetail, choice: PatientChoice): string {
  const chosen = request.candidates.find((c) => c.id === choice);
  if (chosen?.isDeleted) return t("restores", { name: candidateName(chosen) });
  const reused = chosen ?? defaultMatch(request);
  return reused ? reusedOutcome(t, reused) : t("createsNew");
}

function createsPatient(request: BookingRequestDetail, choice: PatientChoice): boolean {
  return !request.candidates.some((c) => c.id === choice) && !defaultMatch(request);
}

function approveBody(request: BookingRequestDetail, choice: PatientChoice, patientTypeId: string) {
  const chosen = request.candidates.find((c) => c.id === choice);
  if (!chosen) return createsPatient(request, choice) && patientTypeId ? { patientTypeId } : {};
  return chosen.isDeleted ? { restorePatientId: chosen.id } : { existingPatientId: chosen.id };
}

function CandidateCard({ c, timezone }: { c: RequestCandidate; timezone: string }) {
  const t = useTranslations("Drawers.request");
  const state = c.isDeleted
    ? (c.deletedAt ? t("deletedOn", { date: fmtDate(c.deletedAt, timezone) }) : t("deleted"))
    : c.status === "INACTIVE" ? t("inactive") : t("active");
  const facts = [
    state,
    c.lastVisitAt ? t("lastVisit", { date: fmtDate(c.lastVisitAt, timezone) }) : t("noVisits"),
    c.whatsappNumber,
    c.smsNumber,
    c.whatsappUnverified ? t("unverified") : null,
    c.portalAccessEnabled ? null : t("portalOff"),
  ].filter(Boolean);
  return (
    <span style={{ display: "block" }} data-testid={`request-candidate-${c.id}`}>
      <span style={{ fontWeight: 600, color: "var(--c-gray-900)" }}>{candidateName(c)}</span>
      {facts.map((fact) => (
        <span key={fact} className="form-input-hint" style={{ display: "block" }}>{fact}</span>
      ))}
    </span>
  );
}

function CandidatesSection({ request, choice, onChoose, timezone }: {
  request: BookingRequestDetail;
  choice: PatientChoice;
  onChoose: (c: PatientChoice) => void;
  timezone: string;
}) {
  const t = useTranslations("Drawers.request");
  const { candidates } = request;
  if (candidates.length === 0) return null;
  const onPhone = isPhoneRequest(request);
  const active = candidates.filter((c) => !c.isDeleted);
  const deleted = candidates.filter((c) => c.isDeleted);
  const match = defaultMatch(request);
  // A number can be shared, so its other records can be picked. An email has one active record, and restoring is only
  // possible while none holds it.
  const pickable = onPhone ? active.filter((c) => c !== match) : [];
  const canChoose = request.status === "PENDING" && (onPhone ? pickable.length + deleted.length > 0 : active.length === 0 && deleted.length > 0);

  return (
    <Section title={onPhone ? t("candidatesPhone") : t("candidatesEmail")} testId="request-candidates">
      {(!onPhone || !canChoose) && active.map((c) => <CandidateCard key={c.id} c={c} timezone={timezone} />)}
      {canChoose ? (
        <fieldset className="form-stack form-fieldset-plain" style={{ marginTop: 8 }}>
          <legend className="form-label form-fieldset-legend">{t("whichPatient")}</legend>
          <label style={{ display: "flex", gap: 10, alignItems: "flex-start", cursor: "pointer" }}>
            <input
              type="radio"
              className="radio"
              name="request-patient"
              checked={choice === null}
              onChange={() => onChoose(null)}
              data-testid="request-choice-new"
            />
            {match ? (
              <span>
                Usar a <CandidateCard c={match} timezone={timezone} />
              </span>
            ) : (
              <span>{t("newPatient")}</span>
            )}
          </label>
          {pickable.map((c) => (
            <label key={c.id} style={{ display: "flex", gap: 10, alignItems: "flex-start", cursor: "pointer" }}>
              <input
                type="radio"
                className="radio"
                name="request-patient"
                checked={choice === c.id}
                onChange={() => onChoose(c.id)}
                data-testid={`request-choice-existing-${c.id}`}
              />
              <span>
                Usar a <CandidateCard c={c} timezone={timezone} />
              </span>
            </label>
          ))}
          {deleted.map((c) => (
            <label key={c.id} style={{ display: "flex", gap: 10, alignItems: "flex-start", cursor: "pointer" }}>
              <input
                type="radio"
                className="radio"
                name="request-patient"
                checked={choice === c.id}
                onChange={() => onChoose(c.id)}
                data-testid={`request-choice-restore-${c.id}`}
              />
              <span>
                Restaurar a <CandidateCard c={c} timezone={timezone} />
              </span>
            </label>
          ))}
        </fieldset>
      ) : (
        deleted.map((c) => <CandidateCard key={c.id} c={c} timezone={timezone} />)
      )}
    </Section>
  );
}

export function RequestDrawer({ requestId, onClose, onResolved }: {
  requestId: string;
  onClose: () => void;
  /** After approve/reject (or a stale request), so the list and badge refresh. */
  onResolved: () => void;
}) {
  const tDrawers = useTranslations("Drawers");
  const t = useTranslations("Drawers.request");
  const timezone = useDisplayTimezone();
  const { request, loading, error, fetchRequest } = useFetchBookingRequest(requestId);
  const { approve, reject, loading: resolving, error: resolveError } = useResolveBookingRequest();
  const [ choice, setChoice ] = useState<PatientChoice>(null);
  const { patientTypes, defaultType } = useFetchPatientTypes();
  const [ chosenTypeId, setChosenTypeId ] = useState("");
  const patientTypeId = chosenTypeId || defaultType?.id || "";
  const [ confirmReject, setConfirmReject ] = useState(false);
  const [ done, setDone ] = useState<string | null>(null);

  async function run(action: () => Promise<unknown>, doneMessage: string) {
    setDone(null);
    try {
      await action();
      setConfirmReject(false);
      setDone(doneMessage);
    } catch {
      // The error is shown from `resolveError`; a request that is no longer pending still refreshes below.
    } finally {
      onResolved();
      void fetchRequest();
    }
  }

  const pending = request?.status === "PENDING";
  const footer = pending ? (
    <>
      <button
        type="button"
        className="btn-secondary"
        disabled={resolving}
        onClick={() => setConfirmReject(true)}
        data-testid="request-reject"
      >
        {t("reject")}
      </button>
      <button
        type="button"
        className="btn-primary"
        disabled={resolving}
        onClick={() => run(
          () => approve(requestId, request ? approveBody(request, choice, patientTypeId) : {}),
          t("approved"),
        )}
        data-testid="request-approve"
      >
        {resolving ? t("saving") : t("approve")}
      </button>
    </>
  ) : undefined;

  return (
    <>
      <DrawerShell
        title={request ? `${request.name} ${request.lastName}` : t("title")}
        eyebrow={request?.kind === "REVIEW" ? t("eyebrowReview") : t("eyebrow")}
        icon={Inbox}
        status={request ? <RequestStatusPill status={request.status} /> : undefined}
        footer={footer}
        onClose={onClose}
        panelTestId="request-drawer"
        closeTestId="request-drawer-close"
      >
        {!request && (loading || !error) && <DrawerState message={t("loading")} />}
        {!request && error && <DrawerState message={error} error />}
        {request && (
          <>
            {resolveError && (
              <div className="error-inline" role="alert" data-testid="request-error">{resolveError}</div>
            )}
            {done && !resolveError && (
              <p className="form-input-hint" role="status" data-testid="request-done">{done}</p>
            )}
            {request.kind === "REVIEW" && pending && (
              <p className="form-input-hint" data-testid="request-review-reason">
                {isPhoneRequest(request)
                  ? t("reviewPhone")
                  : t("reviewEmail")}
              </p>
            )}
            <Section title={t("requested")}>
              <Row icon={STATUS_ICONS.calendar} label={tDrawers("date")} value={fmtDate(request.startAt, timezone)} />
              <Row icon={STATUS_ICONS.pending} label={tDrawers("time")} value={`${fmtTime(request.startAt, timezone)} – ${fmtTime(request.endAt, timezone)}`} />
              <Row icon={null} label={t("type")} value={request.type.name} />
              <Row icon={null} label={t("place")} value={request.location.isVirtual ? t("virtual", { place: request.location.name }) : request.location.name} />
              {pending && (
                <Row icon={STATUS_ICONS.warning} label={t("expires")} value={fmtDateTime(request.holdExpiresAt, timezone)} testId="request-hold-expires" />
              )}
              {request.resolvedAt && <Row icon={null} label={t("resolved")} value={fmtDateTime(request.resolvedAt, timezone)} />}
            </Section>
            <Section title={t("patientData")}>
              {request.verifiedPhone
                ? <Row icon={null} label={t("verified", { channel: request.contactChannel === "SMS" ? "SMS" : "WhatsApp" })} value={request.verifiedPhone} testId="request-verified-phone" />
                : <Row icon={null} label={t("emailVerified")} value={request.email} />}
              <Row icon={null} label={t("nameUnverified")} value={`${request.name} ${request.lastName}`} />
              <Row
                icon={null}
                label={t("consent")}
                value={t("consentValue", { version: request.consent.policyVersion, date: fmtDateTime(request.consent.acceptedAt, timezone) })}
              />
            </Section>
            <CandidatesSection request={request} choice={choice} onChoose={setChoice} timezone={timezone} />
            {pending && (
              <p className="form-input-hint" data-testid="request-outcome">{approvalOutcome(t, request, choice)}</p>
            )}
            {pending && createsPatient(request, choice) && patientTypes.length > 0 && (
              <label className="form-label" style={{ marginBottom: 16 }}>
                {t("patientType")}
                <CustomSelect
                  value={patientTypeId}
                  options={patientTypes.map((type) => ({ value: type.id, label: type.name }))}
                  onChange={(v) => setChosenTypeId(v)}
                  data-testid="request-patient-type-select"
                />
              </label>
            )}
            <Section title={tDrawers("systemInfo")} quiet>
              <OverlayLink
                href={activityHref({ entityId: request.id })}
                className="drawer-link"
                data-testid="request-drawer-audit-link"
              >
                <DETAIL_ICONS.history size={15} aria-hidden="true" /> {tDrawers("activityLink")}
              </OverlayLink>
            </Section>
          </>
        )}
      </DrawerShell>
      {confirmReject && (
        <ConfirmDialog
          icon={STATUS_ICONS.cancelled}
          title={t("rejectTitle")}
          confirmLabel={t("reject")}
          loadingLabel={t("rejecting")}
          loading={resolving}
          error={resolveError}
          nested
          testId="request-reject-confirm"
          onClose={() => setConfirmReject(false)}
          onConfirm={() => run(() => reject(requestId), t("rejected"))}
        >
          {t("rejectBody")}
        </ConfirmDialog>
      )}
    </>
  );
}
