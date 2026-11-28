import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CustomSelect, type SelectOption } from "@/src/components/CustomSelect";

const YEARS: SelectOption[] = Array.from({ length: 121 }, (_, i) => ({ value: String(2026 - i), label: String(2026 - i) }));
const WORDS: SelectOption[] = [
    { value: "0", label: "Marzo" },
    { value: "1", label: "Abril", disabled: true },
    { value: "2", label: "Mayo" },
    { value: "3", label: "Márcia" },
    { value: "4", label: "Diciembre", disabled: true },
];

function Harness({ initial, options, onChange }: { initial: string; options: SelectOption[]; onChange?: (v: string) => void }) {
    const [ value, setValue ] = useState(initial);
    return <CustomSelect aria-label="Año" value={value} options={options} onChange={(v) => { setValue(v); onChange?.(v); }} />;
}

const trigger = () => screen.getByRole("combobox", { name: "Año" });
const active = () => document.getElementById(trigger().getAttribute("aria-activedescendant") ?? "");

describe("CustomSelect", () => {
    const scrolled: string[] = [];
    beforeEach(() => {
        scrolled.length = 0;
        Element.prototype.scrollIntoView = function (this: Element) { scrolled.push(this.textContent ?? ""); };
    });
    afterEach(() => {
        delete (Element.prototype as Partial<Element>).scrollIntoView;
        vi.useRealTimers();
    });

    it("scrolls to the selected option when it opens, and follows the arrows", async () => {
        const user = userEvent.setup();
        render(<Harness initial="1985" options={YEARS} />);
        await user.click(trigger());
        expect(scrolled.at(-1)).toBe("1985");
        await user.keyboard("{ArrowDown}");
        expect(scrolled.at(-1)).toBe("1984");
    });

    it("closes only the list on Escape; the next Escape reaches the surrounding dialog", async () => {
        const user = userEvent.setup();
        const outer = vi.fn();
        render(<div onKeyDown={(e) => { if (e.key === "Escape") outer(); }}><Harness initial="1985" options={YEARS} /></div>);
        await user.click(trigger());
        await user.keyboard("{Escape}");
        expect(screen.queryByRole("listbox")).toBeNull();
        expect(outer).not.toHaveBeenCalled();
        await user.keyboard("{Escape}");
        expect(outer).toHaveBeenCalledTimes(1);
    });

    it("jumps to a typed year and selects it with Enter", async () => {
        const user = userEvent.setup();
        const onChange = vi.fn();
        render(<Harness initial="2026" options={YEARS} onChange={onChange} />);
        await user.click(trigger());
        await user.keyboard("1972{Enter}");
        expect(onChange).toHaveBeenCalledWith("1972");
    });

    it("opens on typing, and starts a new search after a pause", () => {
        vi.useFakeTimers();
        render(<Harness initial="2026" options={YEARS} />);
        const type = (text: string) => { for (const key of text) fireEvent.keyDown(trigger(), { key }); };
        type("1950");
        expect(active()).toHaveTextContent("1950");
        vi.advanceTimersByTime(1000);
        type("2001");
        expect(active()).toHaveTextContent("2001");
    });

    it("types past accents and case, and cycles on a repeated letter", async () => {
        const user = userEvent.setup();
        render(<Harness initial="2" options={WORDS} />);
        await user.click(trigger());
        await user.keyboard("m");
        expect(active()).toHaveTextContent("Márcia");
        await user.keyboard("m");
        expect(active()).toHaveTextContent("Marzo");
        await user.keyboard("m");
        expect(active()).toHaveTextContent("Mayo");
    });

    it("never highlights a disabled option by typing, Home or End", async () => {
        const user = userEvent.setup();
        render(<Harness initial="2" options={WORDS} />);
        await user.click(trigger());
        await user.keyboard("d");
        expect(active()).toHaveTextContent("Mayo");
        await user.keyboard("{End}");
        expect(active()).toHaveTextContent("Márcia");
        await user.keyboard("{Home}");
        expect(active()).toHaveTextContent("Marzo");
    });

    it("points aria-controls at its own list and names the highlighted option", async () => {
        const user = userEvent.setup();
        render(<Harness initial="1985" options={YEARS} />);
        expect(trigger()).not.toHaveAttribute("aria-controls");
        expect(trigger()).not.toHaveAttribute("aria-activedescendant");
        await user.click(trigger());
        expect(trigger()).toHaveAttribute("aria-controls", screen.getByRole("listbox").id);
        expect(active()).toBe(screen.getByRole("option", { name: "1985" }));
    });

    it("closes on Tab", async () => {
        const user = userEvent.setup();
        render(<><Harness initial="1985" options={YEARS} /><button type="button">Después</button></>);
        await user.click(trigger());
        await user.tab();
        expect(screen.queryByRole("listbox")).toBeNull();
        expect(screen.getByRole("button", { name: "Después" })).toHaveFocus();
    });

    it("keeps focus on the trigger when an option is picked with the mouse", async () => {
        const user = userEvent.setup();
        render(<Harness initial="1985" options={YEARS} />);
        await user.click(trigger());
        await user.click(screen.getByRole("option", { name: "1990" }));
        expect(trigger()).toHaveTextContent("1990");
        expect(trigger()).toHaveFocus();
    });
});
