import { expect, test } from "vitest";
import { shownName } from "./shownName";

test("a name loses its server's emoji codes and nothing else", () => {
  expect(shownName("Ana :progress: Beltrán :blob_cat:")).toBe("Ana Beltrán");
  expect(shownName(":verified:Ana")).toBe("Ana");
  expect(shownName("Open 10:30:45")).toBe("Open 10:30:45");
  expect(shownName("Note: this")).toBe("Note: this");
  expect(shownName(":blob_cat:")).toBe(":blob_cat:");
  for (const address of ["did:plc:ewvi7nxzyoun6zhxrhs64oiz", "@did:web:ana.example", "https://bsky.brid.gy/ap/did:plc:ewvi7nxzyoun6zhxrhs64oiz"]) expect(shownName(address)).toBe(address);
});
