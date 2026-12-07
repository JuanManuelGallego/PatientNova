"use client";

import { createContext, useContext, useState, useEffect, useCallback, ReactNode } from "react";
import { useRouter } from "next/navigation";
import { API_BASE } from "@/src/config/api";
import { ApiResponse } from "@/src/types/API";
import { User } from '@/src/types/User';
import { clearCsrfToken, fetchWithAuth } from "@/src/api/base/fetchWithAuth";
import { apiErrorMessage, apiFallback } from "@/src/api/base/errorMessages";
import { ApiClientError, parseEnvelope } from "@/src/api/base/apiClients";
import { setDisplayTimezone } from "@/src/utils/TimeUtils";
import { clearAppCaches } from "@/src/utils/appCaches";
import { reportClientError } from "@/src/utils/observability/sentry";
import { readLocaleCookie, writeLocaleCookie } from "@/src/i18n/localeCookie";

interface AuthContextValue {
    user: User | null;
    isAuthenticated: boolean;
    initializing: boolean;
    loading: boolean;
    error: string | null;
    login: (email: string, password: string) => Promise<void>;
    logout: () => Promise<void>;
    updateUser: (user: User) => void;
    refreshUser: () => Promise<void>;
    verifySession: () => Promise<boolean>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
    const [ user, setUserState ] = useState<User | null>(null);
    // Provider-side times render in the user's timezone; set it before the state update so the
    // re-render already formats with it (components subscribe via `useDisplayTimezone`).
    const setUser = useCallback((next: User | null) => {
        setDisplayTimezone(next?.timezone, (invalid) =>
            reportClientError(new Error(`Invalid user timezone "${invalid}", using the browser's`)));
        setUserState(next);
    }, []);
    const [ initializing, setInitializing ] = useState(true);
    const [ loading, setLoading ] = useState(false);
    const router = useRouter();
    const language = user?.language;

    // The provider's saved language is the one the app speaks: pages without one in their URL read it from the cookie.
    useEffect(() => {
        if (!language || readLocaleCookie() === language) return;
        writeLocaleCookie(language);
        router.refresh();
    }, [ language, router ]);
    const [ error, setError ] = useState<string | null>(null);

    const verifySession = useCallback(async () => {
        try {
            const res = await fetchWithAuth(
                `${API_BASE}/users/me`,
                { credentials: "include" },
                { redirectOnUnauthorized: false },
            );
            if (res.ok) {
                const json: ApiResponse = await res.json();
                if (json.success) {
                    setUser(json.data as User);
                    return true;
                }
            }
        } catch {
            // Connection failure: treated as no session.
        }
        setUser(null);
        return false;
    }, [ setUser ]);

    useEffect(() => {
        async function checkSession() {
            await verifySession();
            setInitializing(false);
        }
        void checkSession();
    }, [ verifySession ]);

    const login = useCallback(async (email: string, password: string) => {
        setLoading(true); setError(null);

        try {
            const res = await fetch(`${API_BASE}/auth/login`, {
                method: "POST",
                credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ email, password }),
            });

            // On the login form a bare 401 means bad credentials, not an expired session.
            const loggedIn = await parseEnvelope<User>(res, { 401: apiFallback("login") });

            clearCsrfToken();
            setUser(loggedIn);
        } catch (err) {
            // Only ApiClientError carries a curated Spanish message; anything else (fetch TypeError) is a connection failure.
            const msg = err instanceof ApiClientError ? err.message : apiErrorMessage(0);
            setError(msg);
            throw err;
        } finally {
            setLoading(false);
        }
    }, [ setUser ]);

    const logout = useCallback(async () => {
        setLoading(true); setError(null);
        try {
            await fetchWithAuth(`${API_BASE}/auth/logout`, {
                method: "POST",
                credentials: "include",
            });
        } finally {
            clearCsrfToken();
            void clearAppCaches();
            setUser(null);
            setLoading(false);
        }
    }, [ setUser ]);

    const updateUser = useCallback((updated: User) => {
        setUser(updated);
    }, [ setUser ]);

    const refreshUser = useCallback(async () => {
        try {
            const res = await fetchWithAuth(`${API_BASE}/users/me`, { credentials: "include" });
            if (res.ok) {
                const json: ApiResponse = await res.json();
                if (json.success) setUser(json.data as User);
            }
        } catch {
            // Silently ignore — user data stays as-is
        }
    }, [ setUser ]);

    return (
        <AuthContext.Provider value={{ user, isAuthenticated: user !== null, initializing, loading, error, login, logout, updateUser, refreshUser, verifySession }}>
            {children}
        </AuthContext.Provider>
    );
}

export function useAuthContext() {
    const ctx = useContext(AuthContext);
    if (!ctx) throw new Error("useAuthContext must be used inside <AuthProvider>");
    return ctx;
}
