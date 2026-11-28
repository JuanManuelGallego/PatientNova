const MONEY = new Intl.NumberFormat("es-CO", { useGrouping: "always", maximumFractionDigits: 0 });

/** Without the currency sign, for text that already writes it. */
export function fmtAmount(n: number): string {
    return MONEY.format(n);
}

export function fmtMoney(n: number): string {
    return `$ ${fmtAmount(n)}`;
}
