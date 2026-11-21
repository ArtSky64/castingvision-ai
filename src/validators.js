const fs = require('fs');
const {
  SUPPORTED_ACTIONS,
  SUPPORTED_DETECTORS,
  SUPPORTED_RECOGNITION_MODELS,
} = require('./config');

async function detectImageSignature(filePath) {
  let handle;
  try {
    handle = await fs.promises.open(filePath, 'r');
    const buf = Buffer.alloc(12);
    const { bytesRead } = await handle.read(buf, 0, 12, 0);
    if (bytesRead < 3) return null;

    if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
      return 'image/jpeg';
    }
    if (
      bytesRead >= 8 &&
      buf[0] === 0x89 &&
      buf[1] === 0x50 &&
      buf[2] === 0x4e &&
      buf[3] === 0x47 &&
      buf[4] === 0x0d &&
      buf[5] === 0x0a &&
      buf[6] === 0x1a &&
      buf[7] === 0x0a
    ) {
      return 'image/png';
    }
    if (
      bytesRead >= 12 &&
      buf.toString('ascii', 0, 4) === 'RIFF' &&
      buf.toString('ascii', 8, 12) === 'WEBP'
    ) {
      return 'image/webp';
    }
    return null;
  } finally {
    if (handle) {
      await handle.close();
    }
  }
}

function parseActionsParam(rawActions) {
  if (rawActions === undefined || rawActions === null || rawActions === '') {
    return [...SUPPORTED_ACTIONS];
  }

  const parts = Array.isArray(rawActions)
    ? rawActions
    : String(rawActions).split(',');

  const cleaned = [];
  for (const part of parts) {
    const token = String(part).trim().toLowerCase();
    if (!token) continue;
    if (!SUPPORTED_ACTIONS.includes(token)) {
      throw new Error(
        `Неподдерживаемый атрибут '${token}'. Доступны: ${SUPPORTED_ACTIONS.join(', ')}`
      );
    }
    if (!cleaned.includes(token)) {
      cleaned.push(token);
    }
  }

  if (cleaned.length === 0) {
    throw new Error('Необходимо выбрать хотя бы один атрибут анализа');
  }
  return cleaned;
}

function parseDetectorsParam(rawDetectors) {
  if (
    rawDetectors === undefined ||
    rawDetectors === null ||
    rawDetectors === ''
  ) {
    return ['yunet', 'mtcnn', 'opencv'];
  }

  const parts = Array.isArray(rawDetectors)
    ? rawDetectors
    : String(rawDetectors).split(',');

  const cleaned = [];
  for (const part of parts) {
    const token = String(part).trim().toLowerCase();
    if (!token) continue;
    if (!SUPPORTED_DETECTORS.includes(token)) {
      throw new Error(
        `Неподдерживаемый детектор '${token}'. Доступны: ${SUPPORTED_DETECTORS.join(', ')}`
      );
    }
    if (!cleaned.includes(token)) {
      cleaned.push(token);
    }
  }

  if (cleaned.length === 0) {
    throw new Error('Необходимо выбрать хотя бы один детектор');
  }
  return cleaned;
}

function resolveRecognitionModel(rawModel) {
  if (!rawModel) return 'SFace';
  const match = SUPPORTED_RECOGNITION_MODELS.find(
    (m) => m.toLowerCase() === String(rawModel).trim().toLowerCase()
  );
  if (!match) {
    throw new Error(
      `Неподдерживаемая модель верификации '${rawModel}'. Доступны: ${SUPPORTED_RECOGNITION_MODELS.join(', ')}`
    );
  }
  return match;
}

function createRateLimiter({ windowMs = 60000, maxRequests = 120 } = {}) {
  const hits = new Map();

  return (req, res, next) => {
    if (!maxRequests || maxRequests <= 0) return next();

    const key = req.ip || req.socket?.remoteAddress || 'unknown';
    const now = Date.now();
    const cutoff = now - windowMs;
    const timestamps = (hits.get(key) || []).filter((ts) => ts > cutoff);

    if (timestamps.length >= maxRequests) {
      return res.status(429).json({
        success: false,
        error: 'Слишком много запросов. Повторите попытку через минуту.',
      });
    }

    timestamps.push(now);
    hits.set(key, timestamps);

    if (hits.size > 1000) {
      for (const [entryKey, list] of hits.entries()) {
        const fresh = list.filter((ts) => ts > cutoff);
        if (fresh.length === 0) hits.delete(entryKey);
        else hits.set(entryKey, fresh);
      }
    }

    next();
  };
}

async function safeUnlinkFiles(files) {
  await Promise.all(
    files.map(async (filePath) => {
      if (!filePath) return;
      try {
        await fs.promises.unlink(filePath);
      } catch (err) {
        if (err.code !== 'ENOENT') {
          console.error('Ошибка удаления временного файла:', err);
        }
      }
    })
  );
}

module.exports = {
  detectImageSignature,
  parseActionsParam,
  parseDetectorsParam,
  resolveRecognitionModel,
  createRateLimiter,
  safeUnlinkFiles,
};
