import { defineConfig } from "@neon/config/v1";

const allowedOrigins = [
  "http://localhost:3000",
  ...(process.env.APP_URL && process.env.APP_URL !== "http://localhost:3000"
    ? [process.env.APP_URL]
    : []),
];

export default defineConfig({
  auth: true,
  buckets: {
    [process.env.S3_BUCKET || "trustvault-docs"]: {},
  },
  preview: {
    realtime: {
      allowedOrigins,
    },
  },
  branch: (branch) => ({
    protected: branch.name === "main",
    ...(branch.name === "main" ? {} : { parent: "main", ttl: "7d" }),
  }),
});

