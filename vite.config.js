import { defineConfig } from 'vite';

// Social previews need absolute URLs; Vercel tells us the public domain at build time.
const domain = process.env.VERCEL_PROJECT_PRODUCTION_URL;

export default defineConfig({
  plugins: [{ name: 'site-url', transformIndexHtml: (html) => html.replaceAll('%SITE%', domain ? `https://${domain}` : '') }],
  build: { chunkSizeWarningLimit: 1200, rollupOptions: { input: ['index.html', 'admin.html'] } },
});
