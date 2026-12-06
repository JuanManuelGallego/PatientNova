import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";
import { isLanguage, LANGUAGES, UI_LANGUAGES } from "@/src/i18n/languages";

type Messages = { [ key: string ]: string | Messages };

const DIR = path.resolve(__dirname, "../../messages");
const load = (language: string): Messages => JSON.parse(readFileSync(path.join(DIR, `${language}.json`), "utf8"));

function keys(messages: Messages, prefix = ""): string[] {
    return Object.entries(messages).flatMap(([ key, value ]) =>
        typeof value === "string" ? [ `${prefix}${key}` ] : keys(value, `${prefix}${key}.`));
}

const names = readdirSync(DIR).filter((file) => file.endsWith(".json")).map((file) => file.replace(/\.json$/, ""));
const files = names.filter(isLanguage);

describe("messages", () => {
    it("has a file for every language, and none for another", () => {
        expect(names.toSorted()).toEqual([ ...LANGUAGES ].toSorted());
    });

    it("shows only languages that have a file", () => {
        expect(UI_LANGUAGES.every((language) => files.includes(language))).toBe(true);
    });

    it.each(files)("%s has exactly the Spanish keys", (language) => {
        expect(keys(load(language)).toSorted()).toEqual(keys(load("es")).toSorted());
    });

    it.each(files)("%s messages are valid ICU", (language) => {
        const invalid: string[] = [];
        const t = createTranslator({
            locale: language,
            messages: load(language),
            onError: (error) => {
                if (error.code === "INVALID_MESSAGE") invalid.push(error.message);
            },
        });
        for (const key of keys(load(language))) (t as (key: string) => string)(key);
        expect(invalid).toEqual([]);
    });
});
