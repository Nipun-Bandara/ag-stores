import { config } from "dotenv";
import { defineConfig, env } from "prisma/config";

// Same files Next.js reads locally; .env.local (e.g. from `vercel env pull`) wins.
config({ path: [".env.local", ".env"], quiet: true });

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    url: process.env.DIRECT_URL || env("DATABASE_URL"),
  },
});
