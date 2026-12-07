import { useMemo } from "react";
import { useTranslations } from "next-intl";
import type { AppointmentPaidStatus, AppointmentStatus } from "@/src/types/Appointment";
import type { BookingRequestStatus } from "@/src/types/BookingRequest";
import type { ActionSource, ActionType, EntityType } from "@/src/types/AuditLog";
import type { Relationship, RelationshipStatus, Sex, SubsystemType } from "@/src/types/MedicalRecord";
import type { PatientStatus } from "@/src/types/Patient";
import type { Channel, ReminderStatus, ReminderType } from "@/src/types/Reminder";
import type { AdminRole, AdminStatus } from "@/src/types/User";

type EnumTranslator = ReturnType<typeof useTranslations<"Enums">>;

/** Words every enum the UI shows, from the `Enums` messages. Values the Portal does not know yet show raw. */
export function enumLabels(t: EnumTranslator) {
    return {
        appointmentStatus: (v: AppointmentStatus) => t(`AppointmentStatus.${v}`),
        paidStatus: (v: AppointmentPaidStatus) => t(`PaidStatus.${v}`),
        patientStatus: (v: PatientStatus) => t(`PatientStatus.${v}`),
        channel: (v: Channel) => t(`Channel.${v}`),
        reminderStatus: (v: ReminderStatus) => t(`ReminderStatus.${v}`),
        reminderType: (v: ReminderType) => t(`ReminderType.${v}`),
        entityType: (v: EntityType) => (t.has(`EntityType.${v}`) ? t(`EntityType.${v}`) : v),
        actionType: (v: ActionType) => (t.has(`ActionType.${v}`) ? t(`ActionType.${v}`) : v),
        actionSource: (v: ActionSource) => t(`ActionSource.${v}`),
        subsystem: (v: SubsystemType) => t(`Subsystem.${v}`),
        relationshipStatus: (v: RelationshipStatus) => t(`RelationshipStatus.${v}`),
        sex: (v: Sex) => t(`Sex.${v}`),
        relationship: (v: Relationship) => t(`Relationship.${v}`),
        requestStatus: (v: BookingRequestStatus) => t(`RequestStatus.${v}`),
        userRole: (v: AdminRole) => t(`UserRole.${v}`),
        userStatus: (v: AdminStatus) => t(`UserStatus.${v}`),
        all: () => t("all"),
    };
}

export type EnumLabels = ReturnType<typeof enumLabels>;

export function useEnumLabels(): EnumLabels {
    const t = useTranslations("Enums");
    return useMemo(() => enumLabels(t), [ t ]);
}
