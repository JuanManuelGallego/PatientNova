import type { Patient, Prisma } from '../../generated/prisma/client.ts';

export const userInclude = {
  id: true,
  email: true,
  firstName: true,
  lastName: true,
  displayName: true,
  avatar: true,
  logo: true,
  altLogo: true,
  jobTitle: true,
  role: true,
  status: true,
  timezone: true,
  language: true,
  lastLoginAt: true,
  lastPasswordChange: true,
  reminderActive: true,
  reminderChannel: true,
  phoneNumber: true,
  whatsappNumber: true,
  createdAt: true,
  updatedAt: true,
  bankName: true,
  accountNumber: true,
  nationalId: true,
  bankingKey: true,
  defaultPatientTypeId: true,
} as const;

// Same as userInclude but without the heavy base64 media columns
// (avatar/logo/altLogo). Used for list endpoints where returning every
// user's media inline would bloat the response payload.
export const userListInclude = {
  ...userInclude,
  avatar: false,
  logo: false,
  altLogo: false,
  bankName: false,
  accountNumber: false,
  nationalId: false,
  bankingKey: false,
  defaultPatientTypeId: false,
  isDeleted: true,
  lockedUntil: true,
} as const;

export type UserListItemResponse = Prisma.UserGetPayload<{ select: typeof userListInclude }>;

export interface PaginatedPatients {
  data: Patient[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}
