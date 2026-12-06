import { displayLocale } from "@/src/i18n/displayLocale";

const formats = new Map<string, Intl.NumberFormat>();

function moneyFormat(locale: string): Intl.NumberFormat {
    let format = formats.get(locale);
    if (!format) {
        format = new Intl.NumberFormat(locale, { useGrouping: "always", maximumFractionDigits: 0 });
        formats.set(locale, format);
    }
    return format;
}

/** Without the currency sign, for text that already writes it. */
export function fmtAmount(n: number, locale = displayLocale()): string {
    return moneyFormat(locale).format(n);
}

export function fmtMoney(n: number, locale?: string): string {
    return `$ ${fmtAmount(n, locale)}`;
}
