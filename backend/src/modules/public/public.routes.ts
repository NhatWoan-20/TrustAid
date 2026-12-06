import type { FastifyInstance } from "fastify";

export async function publicRoutes(app: FastifyInstance) {
  app.get("/v1/stats", async (_request, reply) => {
    return reply.send({
      totalDonations: "0",
      totalDisbursements: "0",
      fundBalance: "0",
      proposalsCount: { pending: 0, approved: 0, executed: 0 },
    });
  });

  app.get("/v1/campaigns", async (_request, reply) => {
    return reply.send({ campaigns: [] });
  });

  app.get("/v1/registry/:version", async (request, reply) => {
    const { version } = request.params as { version: string };
    return reply.send({
      version: parseInt(version, 10),
      root: "0x0000000000000000000000000000000000000000000000000000000000000000",
      leafCount: 0,
      leaves: [],
    });
  });
}
