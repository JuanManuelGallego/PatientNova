"use client";

import { useState } from "react";
import { UserCog } from "lucide-react";
import { useFetchUsers } from "@/src/api/users/useFetchUsers";
import { useDeleteUser, useRestoreUser, useUpdateUser } from "@/src/api/users/useManageUser";
import { mutationErrorMessage } from "@/src/api/base/useApiMutation";
import { InlineError } from "@/src/components/Info/InlineError";
import { ConfirmDialog } from "@/src/components/Modals/ConfirmDialog";
import { SettingsList } from "@/src/components/Settings/SettingsList";
import { PageHeader } from "@/src/components/PageHeader";
import { TabNav } from "@/src/components/TabNav";
import { ACTION_ICONS, STATUS_ICONS } from "@/src/config/icons";
import { useDisplayTimezone } from "@/src/hooks/useDisplayTimezone";
import { useAuthContext } from "@/src/providers/AuthContext";
import { fmtDateTime } from "@/src/utils/TimeUtils";
import { AdminStatus, type ManagedUser } from "@/src/types/User";
import { UserModal } from "./UserModal";
import { userDisplayName } from "./userLabels";
import { useEnumLabels } from "@/src/i18n/enumLabels";
import { useTranslations } from "next-intl";
import { UserStatusPill } from "./UserStatusPill";
import { apiFallback } from "@/src/api/base/errorMessages";

enum UsersTab {
    Active = "active",
    Deleted = "deleted",
}

const BRAND_PILL: React.CSSProperties = { background: "var(--c-brand-light)", color: "var(--c-brand)" };
const SUBTEXT: React.CSSProperties = { fontSize: 12, color: "var(--c-gray-500)", marginTop: 2 };

export function UsersView() {
    const labels = useEnumLabels();
    const tCommon = useTranslations("Common");
    const t = useTranslations("Admin");
    const { user: me } = useAuthContext();
    const timezone = useDisplayTimezone();
    const [ tab, setTab ] = useState<UsersTab>(UsersTab.Active);
    const { users, loading, error, refetch } = useFetchUsers({ includeDeleted: true });
    const shown = users?.filter((u) => u.isDeleted === (tab === UsersTab.Deleted));
    const { deleteUser, loading: deleting } = useDeleteUser();
    const { restoreUser, loading: restoring } = useRestoreUser();
    const { updateUser, loading: unlocking } = useUpdateUser();

    const [ modalUser, setModalUser ] = useState<ManagedUser | null | undefined>(undefined);
    const [ deleteTarget, setDeleteTarget ] = useState<ManagedUser | null>(null);
    const [ deleteError, setDeleteError ] = useState<string | null>(null);
    const [ rowError, setRowError ] = useState<string | null>(null);

    async function confirmDelete() {
        if (!deleteTarget) return;
        setDeleteError(null);
        try {
            await deleteUser(deleteTarget.id);
            setDeleteTarget(null);
            refetch();
        } catch (err) {
            setDeleteError(mutationErrorMessage(err, apiFallback("deleteUser")));
        }
    }

    async function handleRestore(u: ManagedUser) {
        setRowError(null);
        try {
            await restoreUser(u.id);
            refetch();
        } catch (err) {
            setRowError(mutationErrorMessage(err, apiFallback("restoreUser")));
        }
    }

    async function handleUnlock(u: ManagedUser) {
        setRowError(null);
        try {
            await updateUser(u.id, { status: AdminStatus.ACTIVE });
            refetch();
        } catch (err) {
            setRowError(mutationErrorMessage(err, apiFallback("unlockUser")));
        }
    }

    function renderRow(u: ManagedUser) {
        const isMe = u.id === me?.id;
        const isLocked = !u.isDeleted && !!u.lockedUntil;
        return (
            <div
                key={u.id}
                className="location-card"
                data-testid={`user-row-${u.id}`}
                style={{ padding: 0, height: "auto" }}
            >
                <div style={{ padding: "12px 16px", display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
                    <div style={{ flex: "1 1 200px", minWidth: 0 }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap", fontWeight: 600, fontSize: 14 }}>
                            <span style={{ overflowWrap: "anywhere" }}>{userDisplayName(u)}</span>
                            {isMe && <span className="pill" style={BRAND_PILL}>{t("you")}</span>}
                            <span className="pill" style={BRAND_PILL}>{labels.userRole(u.role)}</span>
                            <UserStatusPill status={u.status} isDeleted={u.isDeleted} />
                            {isLocked && (
                                <span className="pill status-icon-pill">
                                    <STATUS_ICONS.warning size={15} style={{ color: "var(--c-warning)" }} aria-hidden="true" />
                                    {t("locked")}
                                </span>
                            )}
                        </div>
                        <div style={{ ...SUBTEXT, overflowWrap: "anywhere" }}>{u.email}</div>
                        <div style={SUBTEXT}>
                            {u.lastLoginAt ? t("lastLogin", { date: fmtDateTime(u.lastLoginAt, timezone) }) : t("neverLoggedIn")}
                        </div>
                    </div>
                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                        {u.isDeleted ? (
                            <button type="button" className="btn-secondary" disabled={restoring} onClick={() => handleRestore(u)}>{t("restore")}</button>
                        ) : (
                            <>
                                {isLocked && u.status === AdminStatus.ACTIVE && (
                                    <button type="button" className="btn-secondary" disabled={unlocking} onClick={() => handleUnlock(u)}>{t("unlock")}</button>
                                )}
                                <button type="button" className="btn-secondary" onClick={() => { setRowError(null); setModalUser(u); }}>{t("edit")}</button>
                                {!isMe && (
                                    <button type="button" className="btn-secondary" onClick={() => { setRowError(null); setDeleteError(null); setDeleteTarget(u); }}>{t("delete")}</button>
                                )}
                            </>
                        )}
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className="settings-stack">
            <PageHeader
                title={t("title")}
                subtitle={t("subtitle")}
                actions={<button type="button" className="btn-primary btn-hero" onClick={() => setModalUser(null)} data-testid="users-new-button">{t("newUser")}</button>}
            />
            <TabNav
                items={[ { key: UsersTab.Active, label: t("active") }, { key: UsersTab.Deleted, label: t("deleted") } ]}
                active={tab}
                onSelect={(key) => { setRowError(null); setTab(key as UsersTab); }}
                testIdPrefix="users-tab"
            />
            {rowError && <InlineError message={rowError} />}
            <SettingsList<ManagedUser>
                title={t("accounts")}
                description={t("accountsDesc")}
                items={shown}
                loading={loading}
                error={error}
                onRetry={() => refetch()}
                empty={tab === UsersTab.Deleted
                    ? { icon: ACTION_ICONS.delete, title: t("noDeleted"), sub: t("noDeletedSub") }
                    : { icon: UserCog, title: t("noUsers"), sub: t("noUsersSub") }}
                renderItem={renderRow}
            />
            {modalUser !== undefined && (
                <UserModal
                    user={modalUser}
                    onClose={() => setModalUser(undefined)}
                    onSaved={() => { setModalUser(undefined); refetch(); }}
                />
            )}
            {deleteTarget && (
                <ConfirmDialog
                    icon={ACTION_ICONS.delete}
                    title={t("confirmDelete", { name: userDisplayName(deleteTarget) })}
                    confirmLabel={tCommon("delete")}
                    loading={deleting}
                    error={deleteError}
                    onClose={() => setDeleteTarget(null)}
                    onConfirm={confirmDelete}
                >
                    <p className="modal-confirm__text">{t("confirmDeleteText")}</p>
                </ConfirmDialog>
            )}
        </div>
    );
}
