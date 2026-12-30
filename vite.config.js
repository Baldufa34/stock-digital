import { defineConfig, loadEnv } from "vite";
import handler from "./api/stock.js";
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  for (const k of [
    "DATABASE_URL",
    "SUPABASE_URL",
    "SUPABASE_PUBLIC_KEY",
    "PLATFORM_ADMIN_ID",
  ])
    if (env[k]) process.env[k] = env[k];
  return {
    plugins: [
      {
        name: "stock-api",
        configureServer(server) {
          server.middlewares.use("/api/stock", async (req, res) => {
            res.status = (n) => {
              res.statusCode = n;
              return res;
            };
            res.json = (x) => {
              res.setHeader("content-type", "application/json");
              res.end(JSON.stringify(x));
            };
            let input = "";
            for await (const part of req) {
              input += part;
              if (input.length > 100000) return res.status(413).end();
            }
            try {
              req.body = JSON.parse(input || "{}");
              await handler(req, res);
            } catch {
              res.status(400).end();
            }
          });
        },
      },
    ],
  };
});
