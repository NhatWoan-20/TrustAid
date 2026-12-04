import { describe, expect, it } from "vitest";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);

describe("scaffold", () => {
  it("nạp được snarkjs và circomlibjs", async () => {
    const snarkjs = require("snarkjs") as { groth16: unknown };
    const { buildPoseidon } = require("circomlibjs");
    const poseidon = await buildPoseidon();
    expect(snarkjs.groth16).toBeTypeOf("object");
    expect(typeof poseidon.F).toBe("object"); // Finite field API
  });
});
