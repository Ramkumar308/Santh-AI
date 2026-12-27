import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig, Plugin } from 'vite';
import { fetchMandiPricesWithCache } from './src/data/mandiSnapshot';

function mandiApiDevPlugin(): Plugin {
  return {
    name: 'mandi-api-dev',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (req.url && req.url.startsWith('/api/mandi-prices')) {
          const apiKey = process.env.AGMARKNET_API_KEY || process.env.VITE_AGMARKNET_API_KEY;
          const urlObj = new URL(req.url, 'http://localhost');
          const payload = await fetchMandiPricesWithCache({
            state: urlObj.searchParams.get('state') || 'Tamil Nadu',
            commodity: urlObj.searchParams.get('commodity') || undefined,
            market: urlObj.searchParams.get('market') || undefined,
            district: urlObj.searchParams.get('district') || undefined,
            limit: parseInt(urlObj.searchParams.get('limit') || '50', 10) || 50,
            offset: parseInt(urlObj.searchParams.get('offset') || '0', 10) || 0,
            apiKey
          });

          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify(payload));
          return;
        }
        next();
      });
    }
  };
}

export default defineConfig(() => {
  return {
    plugins: [react(), tailwindcss(), mandiApiDevPlugin()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      port: 3000,
      host: '0.0.0.0',
      strictPort: true,
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
