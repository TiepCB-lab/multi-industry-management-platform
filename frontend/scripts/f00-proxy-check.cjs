// Run in an isolated network namespace with the F00 backend on localhost:8080.
const { spawn } = require('node:child_process');
const net = require('node:net');
const path = require('node:path');
async function main() {
  let app;
  try {
    await new Promise((resolve, reject) => {
      const probe = net.createServer();
      probe.once('error', reject);
      probe.listen(5173, '0.0.0.0', () => probe.close(resolve));
    });
    app = spawn(process.execPath, [path.join(__dirname, '../node_modules/vite/bin/vite.js'), '--host', '0.0.0.0'], { stdio: 'ignore' });
    let response;
    for (let i = 0; i < 60; i++) {
      if (app.exitCode !== null) throw new Error('Vite exited before becoming ready');
      try { response = await fetch('http://127.0.0.1:5173/login'); break; }
      catch { await new Promise(r => setTimeout(r, 500)); }
    }
    if (!response) throw new Error('Vite did not start');
    const login = response.status;
    const health = await (await fetch('http://127.0.0.1:8080/actuator/health')).json();
    const direct = (await fetch('http://127.0.0.1:8080/api/v1/catalog/items')).status;
    const proxied = (await fetch('http://127.0.0.1:5173/api/v1/catalog/items')).status;
    console.log(JSON.stringify({ login, health: health.status, direct, proxied }));
    if (login !== 200 || health.status !== 'UP' || direct !== 401 || proxied !== 401) process.exitCode = 1;
  } catch (error) { console.error(error.message); process.exitCode = 1; }
  finally { app?.kill('SIGTERM'); }
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
