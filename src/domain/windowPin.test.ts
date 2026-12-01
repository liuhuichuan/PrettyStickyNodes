import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

describe("PIN-01 always-on-top config", () => {
  it("enables alwaysOnTop on the main Tauri window", () => {
    const confPath = resolve(process.cwd(), "src-tauri/tauri.conf.json");
    const conf = JSON.parse(readFileSync(confPath, "utf8")) as {
      app: { windows: Array<{ alwaysOnTop?: boolean }> };
    };
    expect(conf.app.windows[0]?.alwaysOnTop).toBe(true);
  });
});
