import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    // En desarrollo cumple el papel de la regla /api/* de Render: el navegador ve un
    // solo dominio, que es lo que necesita la cookie de sesión.
    proxy: { "/api": "http://localhost:3001" },
  },
});
