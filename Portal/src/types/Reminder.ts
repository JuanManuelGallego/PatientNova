import { Appointment } from "./Appointment";
import { Patient } from "./Patient";

export interface Reminder {
  id: string;

  createdAt: string;
  updatedAt: string;

  channel: Channel;
  to: string;

  contentSid?: string | null;
  contentVariables?: Record<string, string> | null;
  body?: string | null;
  subject?: string | null;

  status: ReminderStatus;
  error?: string | null;
  /** Why it failed, for `useReminderError` to word (`twilio:<code>`, `delivery:timeout`, `send:not-enqueued`). */
  errorCode?: string | null;

  sendMode: ReminderMode;
  sendAt: string;
  sentAt?: string | null;
  messageId?: string | null;
  retryCount?: number;

  appointmentId?: string | null;
  patientId: string;

  appointment?: Appointment | null;
  patient?: Patient;

  mediaUrl?: string | null;
}

export type ReminderInlineData = {
  channel: Channel;
  to: string;
  sendMode: ReminderMode;
  contentSid?: string;
  contentVariables?: Record<string, string>;
  sendAt?: string;
  status?: ReminderStatus;
  body?: string;
  subject?: string;
};

export type ReminderForm = {
  patientId: string;
  message: string;
  sendAt: string;
  selectedTemplate: string;
  contentVariables: Record<string, string>;
  appointmentId: string;
};

export enum ReminderStatus {
  PENDING = "PENDING",
  SENT = "SENT",
  FAILED = "FAILED",
  CANCELLED = "CANCELLED",
  QUEUED = "QUEUED",
}

export enum Channel {
  WHATSAPP = "WHATSAPP",
  SMS = "SMS",
  EMAIL = "EMAIL",
}

export enum ReminderMode {
  IMMEDIATE = "IMMEDIATE",
  SCHEDULED = "SCHEDULED",
}

export interface ScheduledReminderJob {
  id: string;
  channel: Channel;
  to: string | null;
  sentAt: string;
  sendAt: string;
  status: ReminderStatus;
  messageSid?: string;
  error?: string;
}

export interface BulkRemindersResult {
  patientId: string;
  name: string;
  channel: Channel;
  status: "ok" | "error" | "skipped";
  reason?: string;
}

export enum ReminderType {
  NONE = "NINGUNO",
  IMMEDIATE = "IMMEDIATE",
  ONE_HOUR_BEFORE = "1_HORA_ANTES",
  ONE_DAY_BEFORE = "1_DIA_ANTES",
  SAME_DAY_MORNING = "MANANA_DEL_DIA",
  PREVIOUS_DAY_MORNING = "MANANA_DIA_ANTES",
  PREVIOUS_DAY_EVENING = "TARDE_DIA_ANTES",
  MANUAL = "MANUAL",
}

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

export interface ClockReminder {
  daysBefore: number;
  hour: number;
  minute: number;
}

export const REMINDER_TYPE_CONFIG: Record<
  ReminderType,
  { offsetMs: number; clock?: ClockReminder }
> = {
  [ReminderType.NONE]: { offsetMs: 0 },
  [ReminderType.MANUAL]: { offsetMs: 0 },
  [ReminderType.IMMEDIATE]: { offsetMs: 0 },
  [ReminderType.ONE_HOUR_BEFORE]: { offsetMs: HOUR_MS },
  [ReminderType.ONE_DAY_BEFORE]: { offsetMs: DAY_MS },
  [ReminderType.SAME_DAY_MORNING]: {
    offsetMs: 0,
    clock: { daysBefore: 0, hour: 8, minute: 0 },
  },
  [ReminderType.PREVIOUS_DAY_MORNING]: {
    offsetMs: 0,
    clock: { daysBefore: 1, hour: 9, minute: 0 },
  },
  [ReminderType.PREVIOUS_DAY_EVENING]: {
    offsetMs: 0,
    clock: { daysBefore: 1, hour: 18, minute: 0 },
  },
};

export const RELATIVE_REMINDER_TYPES: ReminderType[] = [
  ReminderType.ONE_HOUR_BEFORE,
  ReminderType.ONE_DAY_BEFORE,
];

export interface FetchRemindersFilters {
  status?: ReminderStatus[];
  search?: string;
  patientId?: string;
  dateFrom?: string;
  dateTo?: string;
  page?: number;
  pageSize?: number;
  orderBy?: "sendAt" | "createdAt" | "status" | "updatedAt";
  order?: "asc" | "desc";
}

export const MAX_RETRIES = 1

export const CLOCK_REMINDER_TYPES: ReminderType[] = [
  ReminderType.SAME_DAY_MORNING,
  ReminderType.PREVIOUS_DAY_MORNING,
  ReminderType.PREVIOUS_DAY_EVENING,
];
