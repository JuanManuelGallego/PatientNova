import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import path from "path";

export default defineConfig({
    plugins: [ react() ],
    test: {
        environment: "jsdom",
        globals: true,
        include: [ "test/**/*.test.{ts,tsx}" ],
        setupFiles: [ "./test/setup.ts" ],
        // next-intl imports `next/navigation` without an extension, which only Vite's resolver understands.
        server: { deps: { inline: [ "next-intl" ] } },
    },
    resolve: {
        alias: {
            "@": path.resolve(__dirname, "."),
        },
    },
});
