import { expect, it } from "vitest";

import { deriveTheme, toHex } from "./colors";
import { THEMES } from "./themes";

it("finds the built-in themes' colours readable", () => {
  for (const [name, [background, accent]] of Object.entries(THEMES)) {
    expect(deriveTheme({ background, accent, accent2: accent }).problem, name).toBeNull();
  }
});

it("warns about unreadable combinations", () => {
  const problem = (background: string, accent: string, accent2 = accent) =>
    deriveTheme({ background, accent, accent2 }).problem;
  expect(problem("#808080", "#ffffff")).toBe("text");
  expect(problem("#080b12", "#101830")).toBe("accent");
  expect(problem("#080b12", "#6098ff", "#101830")).toBe("accent");
  expect(problem("#ffffff", "#ffe860")).toBe("accent");
});

it("uses dark text and bright cards on a light background", () => {
  const { variables } = deriveTheme({ background: "#f4f0e8", accent: "#a03000", accent2: "#7040a0" });
  expect(variables["--ink"]).toBe("16 5 0");
  expect(variables["--glow"]).toBe("transparent");
  expect(
    deriveTheme({ background: "#080b12", accent: "#6098ff", accent2: "#a082ff" }).variables,
  ).not.toHaveProperty("--glow");
});

it("keeps the warning colour apart from the accents", () => {
  const alert = (accent: string) =>
    deriveTheme({ background: "#080b12", accent, accent2: accent }).variables["--alert"];
  expect(alert("#6098ff")).toBe("255 92 92");
  expect(alert("#ff5050")).toBe("255 206 64");
});

it("converts theme variables to hex", () => {
  expect(toHex(" 8 11 18")).toBe("#080b12");
});
