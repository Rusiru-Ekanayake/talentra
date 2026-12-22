import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// During "npm run dev", calls to /api are forwarded to the Express server on port 4000
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: { "/api": "http://localhost:4000" },
    allowedHosts: [".ngrok-free.app", ".ngrok.app"], // lets an ngrok tunnel reach the dev server
  },
});
