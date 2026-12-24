import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";

/**
 * Configuration Vite de l'application PWA « Nummus »
 * - React + Tailwind CSS v4
 * - vite-plugin-pwa pour la génération automatique du manifest.json et du Service Worker
 */
export default defineConfig({
  // Déploiement à la racine (Cloudflare Pages : https://<projet>.pages.dev/)
  base: "/",
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["icons/icon.svg", "icons/icon-192.png", "icons/icon-512.png"],
      manifest: {
        name: "Nummus — Collection Numista",
        short_name: "Nummus",
        description:
          "Vérifiez rapidement si une pièce, un billet ou un objet d'exonumia fait partie de votre collection Numista.",
        lang: "fr",
        start_url: "/",
        scope: "/",
        display: "standalone",
        orientation: "portrait-primary",
        background_color: "#FFFFFF",
        theme_color: "#000091",
        icons: [
          {
            src: "/icons/icon-192.png",
            sizes: "192x192",
            type: "image/png",
            purpose: "any",
          },
          {
            src: "/icons/icon-512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "any",
          },
          {
            src: "/icons/icon-maskable-512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
          {
            src: "/icons/icon.svg",
            sizes: "any",
            type: "image/svg+xml",
            purpose: "any",
          },
        ],
      },
      workbox: {
        // Met en cache l'ensemble des ressources statiques pour un fonctionnement 100 % hors-ligne
        globPatterns: ["**/*.{js,css,html,ico,png,svg,woff2}"],
        // Met en cache les images Numista consultées en ligne pour les afficher hors-ligne
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/[a-z0-9-]+\.numista\.com\/.*\.(?:png|jpe?g|webp|gif)$/i,
            handler: "CacheFirst",
            options: {
              cacheName: "numista-images",
              expiration: {
                maxEntries: 500,
                maxAgeSeconds: 30 * 24 * 60 * 60, // 30 jours
              },
              cacheableResponse: {
                statuses: [0, 200],
              },
            },
          },
        ],
      },
      devOptions: {
        // Permet de tester le manifeste PWA même en développement local si besoin
        enabled: true,
        // Évite le faux avertissement Workbox sur dev-dist en mode développement
        suppressWarnings: true,
      },
    }),
  ],
});
