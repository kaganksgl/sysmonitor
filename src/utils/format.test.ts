import { afterEach, describe, expect, it } from "vitest";

import { setLocale } from "../i18n";
import { formatBytes, formatDuration, formatFrequency, formatPercent, formatSpeed } from "./format";

afterEach(() => setLocale("en"));

describe("formatBytes", () => {
  it.each([
    [0, "0 B"],
    [999, "999 B"],
    [1009, "1.0 KB"],
    [1536, "1.5 KB"],
    [17.1 * 1024 ** 3, "17.1 GB"],
    [5000 * 1024 ** 4, "5000.0 TB"],
  ])("%d → %s", (bytes, text) => expect(formatBytes(bytes)).toBe(text));
});

it("follows the language", () => {
  expect(formatPercent(12.34, 1)).toBe("12.3%");
  setLocale("tr");
  expect(formatPercent(12.34, 1)).toBe("%12,3");
  expect(formatSpeed(1536)).toBe("1,5 KB/s");
});

it("switches to GHz from 1000 MHz", () => {
  expect(formatFrequency(700)).toBe("700 MHz");
  expect(formatFrequency(1525)).toBe("1.53 GHz");
});

it("shows the two largest units of a duration", () => {
  expect(formatDuration(59)).toBe("0 min");
  expect(formatDuration(7500)).toBe("2 h 5 min");
  expect(formatDuration(3 * 86400 + 4 * 3600 + 59 * 60)).toBe("3 d 4 h");
});
