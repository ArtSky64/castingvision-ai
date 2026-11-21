const fs = require('fs');
const path = require('path');
const axios = require('axios');
const { spawn } = require('child_process');
const {
  ROOT_DIR,
  PY_HOST,
  PY_PORT,
  PYTHON_SERVICE_URL,
  DEFAULT_DETECTOR,
  resolveDeepfaceHome,
  resolvePythonExecutable,
} = require('./config');

class PythonWorkerManager {
  constructor() {
    this.process = null;
    this.isShuttingDown = false;
    this.restartAttempts = 0;
    this.restartTimer = null;
  }

  start() {
    if (process.env.PYTHON_SERVICE_URL || this.process) {
      return;
    }

    const pythonExe = resolvePythonExecutable();
    const scriptPath = path.join(ROOT_DIR, 'python', 'inference_server.py');

    if (!fs.existsSync(scriptPath)) {
      console.error(`[py-ai] Не найден скрипт инференса: ${scriptPath}`);
      return;
    }

    const env = {
      ...process.env,
      PYTHONIOENCODING: 'utf-8',
      PYTHONUTF8: '1',
      PY_HOST,
      PY_PORT: String(PY_PORT),
      DEEPFACE_HOME: resolveDeepfaceHome(),
      DEFAULT_DETECTOR,
    };

    console.log(`[py-ai] Запуск сервиса инференса (${pythonExe})...`);
    this.process = spawn(pythonExe, ['-u', scriptPath], {
      cwd: ROOT_DIR,
      env,
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    this.process.stdout.on('data', (chunk) => {
      const text = chunk.toString().trim();
      if (text) console.log(text);
    });

    this.process.stderr.on('data', (chunk) => {
      const text = chunk.toString().trim();
      if (text) console.error(`[py-ai stderr] ${text}`);
    });

    this.process.on('error', (err) => {
      console.error(`[py-ai] Ошибка запуска Python процесса: ${err.message}`);
    });

    this.process.on('exit', (code, signal) => {
      this.process = null;
      if (this.isShuttingDown) return;

      console.error(
        `[py-ai] Сервис инференса завершился (code=${code}, signal=${signal})`
      );
      if (this.restartAttempts < 5) {
        this.restartAttempts += 1;
        const delayMs = Math.min(10000, this.restartAttempts * 2000);
        console.log(`[py-ai] Перезапуск через ${delayMs / 1000}с...`);
        this.restartTimer = setTimeout(() => this.start(), delayMs);
      }
    });
  }

  stop() {
    this.isShuttingDown = true;
    if (this.restartTimer) {
      clearTimeout(this.restartTimer);
      this.restartTimer = null;
    }
    if (this.process && !this.process.killed) {
      this.process.kill('SIGTERM');
      this.process = null;
    }
  }
}

async function fetchPythonHealth(serviceUrl = PYTHON_SERVICE_URL) {
  try {
    const response = await axios.get(`${serviceUrl}/health`, {
      timeout: 2500,
      validateStatus: () => true,
    });
    return {
      reachable: true,
      httpStatus: response.status,
      data: response.data || {},
    };
  } catch (err) {
    return {
      reachable: false,
      httpStatus: 503,
      error: err.message,
    };
  }
}

async function waitUntilPythonReady(serviceUrl, maxWaitMs = 30000) {
  const deadline = Date.now() + maxWaitMs;
  while (Date.now() < deadline) {
    const health = await fetchPythonHealth(serviceUrl);
    if (health.reachable) {
      const status = health.data.status;
      if (status === 'ready' || status === 'error') return health;
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  return fetchPythonHealth(serviceUrl);
}

async function callPythonEndpoint({
  serviceUrl,
  endpoint,
  jsonPayload,
  files = [],
  formFields = {},
  remoteUpload = false,
  timeoutMs = 180000,
}) {
  if (remoteUpload) {
    const form = new FormData();
    for (const fileSpec of files) {
      const fileBuf = await fs.promises.readFile(fileSpec.path);
      form.append(
        fileSpec.field,
        new Blob([fileBuf]),
        fileSpec.originalName || 'image.jpg'
      );
    }
    for (const [key, value] of Object.entries(formFields)) {
      if (value !== undefined && value !== null) {
        form.append(key, Array.isArray(value) ? value.join(',') : String(value));
      }
    }

    const response = await fetch(`${serviceUrl}${endpoint}`, {
      method: 'POST',
      body: form,
      signal: AbortSignal.timeout(timeoutMs),
    });
    const data = await response.json().catch(() => ({}));
    return { status: response.status, data };
  }

  const pyResponse = await axios.post(`${serviceUrl}${endpoint}`, jsonPayload, {
    timeout: timeoutMs,
    validateStatus: () => true,
  });
  return { status: pyResponse.status, data: pyResponse.data };
}

module.exports = {
  PythonWorkerManager,
  fetchPythonHealth,
  waitUntilPythonReady,
  callPythonEndpoint,
};
