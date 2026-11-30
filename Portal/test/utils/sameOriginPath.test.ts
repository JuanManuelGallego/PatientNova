import { describe, expect, it } from "vitest";
import { sameOriginPath } from "@/src/utils/sameOriginPath";

describe("sameOriginPath", () => {
  it.each([
    [ "/patients?q=1#top", "/patients?q=1#top" ],
    [ "/settings/integrations", "/settings/integrations" ],
    [ "/", "/" ],
  ])("keeps the same-origin path %s", (raw, expected) => {
    expect(sameOriginPath(raw)).toBe(expected);
  });

  it.each([
    "https://evil.example",
    "//evil.example",
    "/\\evil.example",
    "/\t/evil.example",
    "/\n/evil.example",
    "/.//evil.example",
    "/..//evil.example",
    "/%2e//evil.example",
    "/a/..//evil.example",
    "javascript:alert(1)",
    "patients",
    "",
    null,
  ])("refuses %j", (raw) => {
    expect(sameOriginPath(raw)).toBeNull();
  });
});
