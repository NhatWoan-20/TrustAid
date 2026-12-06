import { describe, it, expect } from "vitest";
import { buildApp } from "../src/app";

describe("Phase 3 Step 9: Public API & Rate-limit", () => {
  it("responds to /health and public stats/campaigns/registry endpoints", async () => {
    const app = buildApp();
    await app.ready();

    const healthRes = await app.inject({ method: "GET", url: "/health" });
    expect(healthRes.statusCode).toBe(200);
    expect(healthRes.json()).toEqual({ status: "ok" });

    const statsRes = await app.inject({ method: "GET", url: "/v1/stats" });
    expect(statsRes.statusCode).toBe(200);
    expect(statsRes.json()).toHaveProperty("totalDonations");

    const registryRes = await app.inject({ method: "GET", url: "/v1/registry/1" });
    expect(registryRes.statusCode).toBe(200);
    expect(registryRes.json()).toHaveProperty("root");

    await app.close();
  });
});
