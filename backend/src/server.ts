import { buildApp } from "./app.js";
import { loadEnv } from "./lib/env.js";

const env = loadEnv();
const app = buildApp(env);

app.listen({ port: env.BACKEND_PORT, host: "0.0.0.0" }).catch((error: unknown) => {
  app.log.error(error);
  process.exit(1);
});
