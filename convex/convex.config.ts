import { defineApp } from "convex/server";
import { v } from "convex/values";

const app = defineApp({
  env: {
    CLERK_JWT_ISSUER_DOMAIN: v.string(),
    APP_TIMEZONE: v.optional(v.string()),
    APP_URL: v.optional(v.string()),
    N8N_TO_CONVEX_SECRET: v.optional(v.string()),
    N8N_TO_CONVEX_SECRET_PREVIOUS: v.optional(v.string()),
  },
});

export default app;
