"use client";

import { Component, type ReactNode, type ErrorInfo } from "react";
import { useTranslations } from "next-intl";
import { reportClientError } from "@/src/utils/observability/sentry";

interface Props {
    children: ReactNode;
    fallback?: ReactNode;
}

interface State {
    hasError: boolean;
    error: Error | null;
}

function ErrorFallback({ message, onRetry }: { message: string | undefined; onRetry: () => void }) {
    const t = useTranslations("Errors");
    return (
        <div style={{ padding: 32, textAlign: "center" }}>
            <h2 style={{ marginBottom: 8 }}>{t("title")}</h2>
            <p style={{ color: "var(--c-gray-400)", marginBottom: 16 }}>{message || t("unexpected")}</p>
            <button className="btn-primary" onClick={onRetry}>{t("retry")}</button>
        </div>
    );
}

export class ErrorBoundary extends Component<Props, State> {
    constructor(props: Props) {
        super(props);
        this.state = { hasError: false, error: null };
    }

    static getDerivedStateFromError(error: Error): State {
        return { hasError: true, error };
    }

    componentDidCatch(error: Error, info: ErrorInfo) {
        console.error("ErrorBoundary caught:", error, info.componentStack);
        reportClientError(error);
    }

    render() {
        if (this.state.hasError) {
            if (this.props.fallback) return this.props.fallback;
            return <ErrorFallback message={this.state.error?.message} onRetry={() => this.setState({ hasError: false, error: null })} />;
        }
        return this.props.children;
    }
}
