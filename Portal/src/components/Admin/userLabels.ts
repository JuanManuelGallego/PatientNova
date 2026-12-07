import type { User } from "@/src/types/User";

export function userDisplayName(u: Pick<User, "displayName" | "firstName" | "lastName" | "email">): string {
    if (u.displayName?.trim()) return u.displayName.trim();
    const full = `${u.firstName ?? ""} ${u.lastName ?? ""}`.trim();
    return full || u.email;
}
