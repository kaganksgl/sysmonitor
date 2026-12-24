import { expect, it } from "vitest";

import { describeKeys } from "./shortcut";

const none = { ctrlKey: false, altKey: false, shiftKey: false, metaKey: false };

it("writes shortcuts the way Rust reads them", () => {
  expect(describeKeys({ ...none, ctrlKey: true, altKey: true, keyCode: 77 })).toBe("Ctrl+Alt+M");
  expect(describeKeys({ ...none, shiftKey: true, ctrlKey: true, keyCode: 55 })).toBe("Ctrl+Shift+7");
  expect(describeKeys({ ...none, altKey: true, shiftKey: true, keyCode: 123 })).toBe("Alt+Shift+F12");
});

it("waits while only modifiers or unsupported keys are down", () => {
  for (const keyCode of [16, 17, 18, 13, 32, 124, 186]) {
    expect(describeKeys({ ...none, ctrlKey: true, altKey: true, keyCode })).toBeNull();
  }
  expect(describeKeys({ ...none, metaKey: true, ctrlKey: true, keyCode: 77 })).toBeNull();
});
