import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      "server-only": fileURLToPath(new URL("./tests/server-only-stub.ts", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    env: { GEMINI_API_KEY: "", GOOGLE_GENERATIVE_AI_API_KEY: "", AI_GATEWAY_API_KEY: "", OPENAI_API_KEY: "", XAI_API_KEY: "", GROQ_API_KEY: "", VERCEL_OIDC_TOKEN: "", TZ: "UTC", REPERES_ACCESS_FILE: ":memory:", REPERES_FILES_DIR: ":memory:" },
  },
});
