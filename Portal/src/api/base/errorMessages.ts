/**
 * Words API failures for the user, from the `ApiErrors` messages. The server's `code` decides the message; its
 * text is English developer text and stays on the error object (`details`) for logging only. Errors are built
 * outside React, so the language provider registers the translator (`setApiErrorTranslator`).
 */

export type ErrorParams = Record<string, string | number>;

/** A key of `ApiErrors` worded with its params, or null when there is no such message. */
export type ApiErrorTranslator = (key: string, params?: ErrorParams) => string | null;

let translate: ApiErrorTranslator = () => null;

export function setApiErrorTranslator(translator: ApiErrorTranslator): void {
    translate = translator;
}

const STATUS_KEYS: Record<number, string> = {
    0: "network",
    400: "invalid",
    401: "session",
    403: "forbidden",
    404: "notFound",
    409: "conflict",
    413: "tooLarge",
    422: "invalid",
    423: "locked",
    429: "tooMany",
};

function byCode(code: string, params: ErrorParams | undefined): string | null {
    if (code === "RECORD_TEMPLATE_INVALID") {
        const problem = translate(`templateProblems.${String(params?.reason)}`, { max: Number(params?.max ?? 0) });
        if (problem) return translate("templateInvalid", { problem });
    }
    return translate(`codes.${code}`, params);
}

function statusMessage(status: number): string {
    const key = STATUS_KEYS[ status ] ?? (status >= 500 ? "server" : "generic");
    return translate(`status.${key}`) ?? "";
}

/** `statusMessages` replaces the status fallback where the caller's context differs (login: 401). */
export function apiErrorMessage(
    status: number,
    statusMessages: Partial<Record<number, string>> = {},
    error: { code?: string | undefined; params?: ErrorParams | undefined } = {},
): string {
    const coded = error.code ? byCode(error.code, error.params) : null;
    return coded ?? statusMessages[ status ] ?? statusMessage(status);
}

/** A fallback the API hooks show when there is no response to word (`ApiErrors.fallbacks`). */
export function apiFallback(key: string): string {
    return translate(`fallbacks.${key}`) ?? statusMessage(-1);
}
