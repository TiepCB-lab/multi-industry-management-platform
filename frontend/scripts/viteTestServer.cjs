// Shared Vite SSR server factory for Node tests.
// Disabling WebSocket/HMR, file watching, and client dep pre-bundling prevents parallel tests
// from colliding on port 24678 or leaking gigabytes of node_modules/.vite/deps_temp_* folders.
function disableClientOptimizerPlugin() {
  return {
    name: 'mimp-test-disable-client-optimizer',
    configResolved(config) {
      if (config.optimizeDeps) {
        config.optimizeDeps.noDiscovery = true;
        config.optimizeDeps.include = [];
      }
      const clientOpt = config.environments?.client?.optimizeDeps;
      if (clientOpt) {
        clientOpt.noDiscovery = true;
        clientOpt.include = [];
      }
    },
  };
}

async function createTestViteServer() {
  const { createServer } = await import('vite');
  return createServer({
    server: { middlewareMode: true, ws: false, hmr: false, watch: null },
    appType: 'custom',
    optimizeDeps: { noDiscovery: true, include: [] },
    plugins: [disableClientOptimizerPlugin()],
  });
}

module.exports = { createTestViteServer };
