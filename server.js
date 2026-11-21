const os = require('os');
const config = require('./src/config');
const validators = require('./src/validators');
const { PythonWorkerManager } = require('./src/pythonManager');
const { createApp } = require('./src/app');

function getLocalIP() {
  const interfaces = os.networkInterfaces();
  const candidates = [];

  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name] || []) {
      if (
        iface.family === 'IPv4' &&
        !iface.internal &&
        !iface.address.startsWith('172.') &&
        !iface.address.startsWith('127.')
      ) {
        candidates.push({ address: iface.address, name });
      }
    }
  }

  if (candidates.length === 0) return 'localhost';

  const eth = candidates.find((ip) => ip.name.toLowerCase().includes('eth'));
  if (eth) return eth.address;

  const wifi = candidates.find(
    (ip) =>
      ip.name.toLowerCase().includes('wlan') ||
      ip.name.toLowerCase().includes('wifi')
  );
  if (wifi) return wifi.address;

  return candidates[0].address;
}

if (require.main === module) {
  const worker = new PythonWorkerManager();
  worker.start();

  const app = createApp();
  const server = app.listen(config.PORT, '0.0.0.0', async () => {
    const localIP = getLocalIP();
    console.log('\n🚀 CastingVision запущен!');
    console.log(`📱 Локально: http://localhost:${config.PORT}`);
    console.log(`🌐 В сети:   http://${localIP}:${config.PORT}`);

    if (String(process.env.ENABLE_NGROK).toLowerCase() === 'true') {
      try {
        const ngrok = require('ngrok');
        const url = await ngrok.connect(config.PORT);
        console.log(`🔗 Ngrok туннель: ${url}\n`);
      } catch (err) {
        console.warn(`⚠️  Не удалось запустить ngrok: ${err.message}`);
      }
    }
  });

  const shutdown = () => {
    worker.stop();
    try {
      app.locals.store?.close();
    } catch {
      // Ignore double-close
    }
    server.close(() => process.exit(0));
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
  process.on('exit', () => worker.stop());
}

module.exports = {
  createApp,
  ...config,
  ...validators,
};
