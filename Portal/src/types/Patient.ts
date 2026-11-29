import { Appointment, AppointmentType } from "./Appointment";
import { MedicalRecord } from "./MedicalRecord";
import { Channel, Reminder } from "./Reminder";

/** Mirrors the Server's limit. */
export const PATIENT_NAME_MAX = 40;

export enum PatientStatus {
  ACTIVE = "ACTIVE",
  INACTIVE = "INACTIVE",
}

export const PATIENT_STATUS_CONFIG: Record<
  PatientStatus,
  { label: string; color: string; bg: string; icon: string }
> = {
  ACTIVE: { label: "Activo", color: "#16A34A", bg: "#F0FDF4", icon: "" },
  INACTIVE: { label: "Inactivo", color: "#D97706", bg: "#FFFBEB", icon: "" },
};

export interface Patient {
  id: string;

  name: string;
  lastName: string;

  whatsappNumber?: string | null;
  whatsappUnverified?: boolean;
  smsNumber?: string | null;
  email?: string | null;

  /** Channel used for every message sent to this patient. */
  reminderChannel: Channel;

  dateOfBirth?: string | null;
  notes?: string | null;
  appointmentTypeId?: string | null;
  patientTypeId: string;

  status: PatientStatus;
  createdAt: string;
  updatedAt: string;

  appointments?: Appointment[];
  reminders?: Reminder[];
  medicalRecord?: MedicalRecord;
  appointmentType?: AppointmentType;
  patientType?: { id: string; name: string };
}

type PatientContacts = Pick<Patient, "whatsappNumber" | "smsNumber" | "email">;

/** The patient's address for a channel (defaults to their reminderChannel). */
export function getPatientContact(
  p: PatientContacts & { reminderChannel?: Channel },
  channel: Channel = p.reminderChannel ?? Channel.WHATSAPP,
): string | null | undefined {
  return channel === Channel.WHATSAPP
    ? p.whatsappNumber
    : channel === Channel.SMS
      ? p.smsNumber
      : p.email;
}

export interface FetchPatientsFilters {
  status?: string | string[];
  search?: string;
  page?: number;
  pageSize?: number;
  orderBy?: "name" | "lastName" | "email" | "createdAt" | "updatedAt";
  order?: "asc" | "desc";
  from?: string;
  to?: string;
}
