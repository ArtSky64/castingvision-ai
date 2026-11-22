const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const {
  PUBLIC_DIR,
  UPLOAD_DIR,
  PORT,
  PYTHON_SERVICE_URL,
  DEFAULT_DETECTOR,
  MAX_BATCH_FILES,
  SUPPORTED_DETECTORS,
  SUPPORTED_ACTIONS,
  SUPPORTED_EMOTIONS,
  SUPPORTED_RECOGNITION_MODELS,
  ALLOWED_MIME_TYPES,
} = require('./config');
const {
  detectImageSignature,
  parseActionsParam,
  parseDetectorsParam,
  resolveRecognitionModel,
  createRateLimiter,
  safeUnlinkFiles,
} = require('./validators');
const {
  fetchPythonHealth,
  waitUntilPythonReady,
  callPythonEndpoint,
} = require('./pythonManager');
const { CastingStore } = require('./castingStore');

function createApp(options = {}) {
  const serviceUrl = (options.pythonServiceUrl || PYTHON_SERVICE_URL).replace(
    /\/+$/,
    ''
  );
  const remoteUpload =
    options.remoteUpload !== undefined
      ? Boolean(options.remoteUpload)
      : Boolean(process.env.PYTHON_SERVICE_URL);
  const rateLimitMax =
    options.rateLimitMax !== undefined
      ? options.rateLimitMax
      : Number(process.env.RATE_LIMIT_MAX || 120);
  const store = options.store || new CastingStore(options.dbPath);

  const app = express();
  const analyzeLimiter = createRateLimiter({
    windowMs: 60000,
    maxRequests: rateLimitMax,
  });

  const storage = multer.diskStorage({
    destination: (req, file, cb) => {
      fs.mkdirSync(UPLOAD_DIR, { recursive: true });
      cb(null, UPLOAD_DIR);
    },
    filename: (req, file, cb) => {
      const ext = path.extname(file.originalname || '').toLowerCase() || '.jpg';
      const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
      cb(null, `${uniqueSuffix}${ext}`);
    },
  });

  const upload = multer({
    storage,
    limits: { fileSize: 10 * 1024 * 1024, files: MAX_BATCH_FILES },
    fileFilter: (req, file, cb) => {
      if (ALLOWED_MIME_TYPES.has(file.mimetype)) {
        cb(null, true);
      } else {
        cb(new Error('Разрешены только изображения JPEG, PNG и WebP'));
      }
    },
  });

  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.header('Access-Control-Allow-Origin', '*');
    res.header(
      'Access-Control-Allow-Methods',
      'GET, POST, PATCH, OPTIONS, PUT, DELETE'
    );
    res.header(
      'Access-Control-Allow-Headers',
      'Origin, X-Requested-With, Content-Type, Accept'
    );
    if (req.method === 'OPTIONS') {
      return res.sendStatus(204);
    }
    next();
  });

  app.use(express.static(PUBLIC_DIR));
  app.use(express.json({ limit: '1mb' }));

  app.get('/', (req, res) => {
    res.sendFile(path.join(PUBLIC_DIR, 'index.html'));
  });

  app.get('/api/health', async (req, res) => {
    const health = await fetchPythonHealth(serviceUrl);
    if (!health.reachable) {
      return res.status(200).json({
        status: 'starting',
        node: { status: 'ok', port: PORT },
        python: {
          status: 'starting',
          supported_detectors: SUPPORTED_DETECTORS,
          supported_actions: SUPPORTED_ACTIONS,
          supported_recognition_models: SUPPORTED_RECOGNITION_MODELS,
          default_detector: DEFAULT_DETECTOR,
        },
      });
    }

    const pyStatus = health.data.status || 'unknown';
    const httpCode = pyStatus === 'error' ? 503 : 200;
    return res.status(httpCode).json({
      status: pyStatus,
      node: { status: 'ok', port: PORT },
      python: health.data,
    });
  });

  async function ensurePythonReady(res) {
    const health = await waitUntilPythonReady(serviceUrl, 30000);
    if (!health.reachable) {
      res.status(503).json({
        success: false,
        error: 'Сервис ИИ ещё запускается, попробуйте через несколько секунд',
      });
      return false;
    }
    if (health.data.status === 'error') {
      res.status(503).json({
        success: false,
        error: health.data.error || 'Ошибка инициализации моделей DeepFace',
      });
      return false;
    }
    return true;
  }

  app.post(
    '/api/analyze-face',
    analyzeLimiter,
    upload.single('photo'),
    async (req, res) => {
      if (!req.file) {
        return res
          .status(400)
          .json({ success: false, error: 'Фото не загружено' });
      }

      const imagePath = req.file.path;

      try {
        const signature = await detectImageSignature(imagePath);
        if (!signature) {
          return res.status(400).json({
            success: false,
            error: 'Файл не является корректным JPEG, PNG или WebP изображением',
          });
        }

        const requestedDetector = (
          req.body?.detector ||
          req.query?.detector ||
          DEFAULT_DETECTOR
        )
          .toString()
          .trim()
          .toLowerCase();

        if (!SUPPORTED_DETECTORS.includes(requestedDetector)) {
          return res.status(400).json({
            success: false,
            error: `Неподдерживаемый детектор '${requestedDetector}'. Доступны: ${SUPPORTED_DETECTORS.join(', ')}`,
          });
        }

        let actions;
        try {
          actions = parseActionsParam(req.body?.actions ?? req.query?.actions);
        } catch (actionErr) {
          return res
            .status(400)
            .json({ success: false, error: actionErr.message });
        }

        if (!(await ensurePythonReady(res))) return;

        const pyResult = await callPythonEndpoint({
          serviceUrl,
          endpoint: '/analyze',
          jsonPayload: {
            image_path: imagePath,
            detector: requestedDetector,
            actions,
          },
          files: [
            {
              field: 'photo',
              path: imagePath,
              originalName: req.file.originalname,
            },
          ],
          formFields: { detector: requestedDetector, actions },
          remoteUpload,
        });

        if (pyResult.status >= 400) {
          return res.status(pyResult.status).json({
            success: false,
            error:
              pyResult.data?.error || 'Ошибка при анализе изображения в Python',
          });
        }

        return res.json(pyResult.data);
      } catch (err) {
        console.error('Ошибка в /api/analyze-face:', err.message);
        return res.status(500).json({
          success: false,
          error: 'Внутренняя ошибка при анализе изображения',
          details: err.message,
        });
      } finally {
        await safeUnlinkFiles([imagePath]);
      }
    }
  );

  app.post(
    '/api/analyze-batch',
    analyzeLimiter,
    upload.array('photos', MAX_BATCH_FILES),
    async (req, res) => {
      const files = req.files || [];
      const tempPaths = files.map((f) => f.path);

      if (files.length === 0) {
        return res.status(400).json({
          success: false,
          error: 'Не загружено ни одного фото (поле photos)',
        });
      }

      try {
        const requestedDetector = (
          req.body?.detector ||
          req.query?.detector ||
          DEFAULT_DETECTOR
        )
          .toString()
          .trim()
          .toLowerCase();

        if (!SUPPORTED_DETECTORS.includes(requestedDetector)) {
          return res.status(400).json({
            success: false,
            error: `Неподдерживаемый детектор '${requestedDetector}'. Доступны: ${SUPPORTED_DETECTORS.join(', ')}`,
          });
        }

        let actions;
        try {
          actions = parseActionsParam(req.body?.actions ?? req.query?.actions);
        } catch (actionErr) {
          return res
            .status(400)
            .json({ success: false, error: actionErr.message });
        }

        const targetEmotionRaw = (
          req.body?.targetEmotion ||
          req.query?.targetEmotion ||
          'happy'
        )
          .toString()
          .trim()
          .toLowerCase();

        if (!SUPPORTED_EMOTIONS.includes(targetEmotionRaw)) {
          return res.status(400).json({
            success: false,
            error: `Неизвестная целевая эмоция '${targetEmotionRaw}'. Доступны: ${SUPPORTED_EMOTIONS.join(', ')}`,
          });
        }

        if (!(await ensurePythonReady(res))) return;

        const items = [];
        let totalFaces = 0;

        for (const file of files) {
          const signature = await detectImageSignature(file.path);
          if (!signature) {
            items.push({
              filename: file.originalname,
              success: false,
              error: 'Некорректная сигнатура изображения',
              count: 0,
              faces: [],
              target_score: -1,
            });
            continue;
          }

          const pyResult = await callPythonEndpoint({
            serviceUrl,
            endpoint: '/analyze',
            jsonPayload: {
              image_path: file.path,
              detector: requestedDetector,
              actions,
            },
            files: [
              {
                field: 'photo',
                path: file.path,
                originalName: file.originalname,
              },
            ],
            formFields: { detector: requestedDetector, actions },
            remoteUpload,
          });

          if (pyResult.status >= 400 || !pyResult.data?.success) {
            items.push({
              filename: file.originalname,
              success: false,
              error: pyResult.data?.error || 'Ошибка анализа файла',
              count: 0,
              faces: [],
              target_score: -1,
            });
            continue;
          }

          const faces = pyResult.data.faces || [];
          totalFaces += faces.length;

          let bestFace = null;
          let targetScore = 0;
          for (const face of faces) {
            const score = Number(face.emotion?.[targetEmotionRaw] ?? 0);
            if (!bestFace || score > targetScore) {
              bestFace = face;
              targetScore = score;
            }
          }

          items.push({
            filename: file.originalname,
            success: true,
            count: faces.length,
            faces,
            best_face: bestFace,
            target_score:
              faces.length > 0 ? Number(targetScore.toFixed(4)) : 0,
            image: pyResult.data.image,
            inference_ms: pyResult.data.inference_ms,
          });
        }

        items.sort((a, b) => b.target_score - a.target_score);
        items.forEach((item, index) => {
          item.rank = index + 1;
        });

        return res.json({
          success: true,
          detector: requestedDetector,
          actions,
          target_emotion: targetEmotionRaw,
          processed: items.length,
          total_faces: totalFaces,
          items,
        });
      } catch (err) {
        console.error('Ошибка в /api/analyze-batch:', err.message);
        return res.status(500).json({
          success: false,
          error: 'Внутренняя ошибка пакетного анализа',
          details: err.message,
        });
      } finally {
        await safeUnlinkFiles(tempPaths);
      }
    }
  );

  app.post(
    '/api/benchmark-detectors',
    analyzeLimiter,
    upload.single('photo'),
    async (req, res) => {
      if (!req.file) {
        return res
          .status(400)
          .json({ success: false, error: 'Фото не загружено' });
      }

      const imagePath = req.file.path;

      try {
        const signature = await detectImageSignature(imagePath);
        if (!signature) {
          return res.status(400).json({
            success: false,
            error: 'Файл не является корректным JPEG, PNG или WebP изображением',
          });
        }

        let detectors;
        let actions;
        try {
          detectors = parseDetectorsParam(
            req.body?.detectors ?? req.query?.detectors
          );
          actions = parseActionsParam(req.body?.actions ?? req.query?.actions);
        } catch (paramErr) {
          return res
            .status(400)
            .json({ success: false, error: paramErr.message });
        }

        if (!(await ensurePythonReady(res))) return;

        const pyResult = await callPythonEndpoint({
          serviceUrl,
          endpoint: '/benchmark',
          jsonPayload: { image_path: imagePath, detectors, actions },
          files: [
            {
              field: 'photo',
              path: imagePath,
              originalName: req.file.originalname,
            },
          ],
          formFields: { detectors, actions },
          remoteUpload,
        });

        if (pyResult.status >= 400) {
          return res.status(pyResult.status).json({
            success: false,
            error: pyResult.data?.error || 'Ошибка бенчмарка детекторов',
          });
        }

        return res.json(pyResult.data);
      } catch (err) {
        console.error('Ошибка в /api/benchmark-detectors:', err.message);
        return res.status(500).json({
          success: false,
          error: 'Внутренняя ошибка бенчмарка детекторов',
          details: err.message,
        });
      } finally {
        await safeUnlinkFiles([imagePath]);
      }
    }
  );

  app.post(
    '/api/verify-faces',
    analyzeLimiter,
    upload.fields([
      { name: 'photo1', maxCount: 1 },
      { name: 'photo2', maxCount: 1 },
    ]),
    async (req, res) => {
      const f1 = req.files?.photo1?.[0];
      const f2 = req.files?.photo2?.[0];
      const pathsToClean = [f1?.path, f2?.path].filter(Boolean);

      if (!f1 || !f2) {
        await safeUnlinkFiles(pathsToClean);
        return res.status(400).json({
          success: false,
          error: 'Необходимо загрузить два изображения (photo1 и photo2)',
        });
      }

      try {
        const [sig1, sig2] = await Promise.all([
          detectImageSignature(f1.path),
          detectImageSignature(f2.path),
        ]);
        if (!sig1 || !sig2) {
          return res.status(400).json({
            success: false,
            error: 'Оба файла должны быть корректными JPEG, PNG или WebP изображениями',
          });
        }

        const detector = (
          req.body?.detector ||
          req.query?.detector ||
          DEFAULT_DETECTOR
        )
          .toString()
          .trim()
          .toLowerCase();
        if (!SUPPORTED_DETECTORS.includes(detector)) {
          return res.status(400).json({
            success: false,
            error: `Неподдерживаемый детектор '${detector}'`,
          });
        }

        let modelName;
        try {
          modelName = resolveRecognitionModel(
            req.body?.model ?? req.query?.model
          );
        } catch (modelErr) {
          return res
            .status(400)
            .json({ success: false, error: modelErr.message });
        }

        if (!(await ensurePythonReady(res))) return;

        const pyResult = await callPythonEndpoint({
          serviceUrl,
          endpoint: '/verify',
          jsonPayload: {
            img1_path: f1.path,
            img2_path: f2.path,
            model: modelName,
            detector,
          },
          files: [
            { field: 'photo1', path: f1.path, originalName: f1.originalname },
            { field: 'photo2', path: f2.path, originalName: f2.originalname },
          ],
          formFields: { model: modelName, detector },
          remoteUpload,
        });

        if (pyResult.status >= 400) {
          return res.status(pyResult.status).json({
            success: false,
            error: pyResult.data?.error || 'Ошибка верификации лиц',
          });
        }

        return res.json(pyResult.data);
      } catch (err) {
        console.error('Ошибка в /api/verify-faces:', err.message);
        return res.status(500).json({
          success: false,
          error: 'Внутренняя ошибка верификации лиц',
          details: err.message,
        });
      } finally {
        await safeUnlinkFiles(pathsToClean);
      }
    }
  );

  // ==========================================
  // CASTING BOARD ROUTES (SQLite persistence)
  // ==========================================
  app.get('/api/casting/roles', (req, res) => {
    res.json({ success: true, roles: store.listRoles() });
  });

  app.post('/api/casting/roles', (req, res) => {
    try {
      const role = store.createRole(req.body || {});
      res.status(201).json({ success: true, role });
    } catch (err) {
      res.status(400).json({ success: false, error: err.message });
    }
  });

  app.delete('/api/casting/roles/:id', (req, res) => {
    try {
      const deleted = store.deleteRole(req.params.id);
      if (!deleted) {
        return res.status(404).json({ success: false, error: 'Роль не найдена' });
      }
      return res.json({ success: true });
    } catch (err) {
      return res.status(400).json({ success: false, error: err.message });
    }
  });

  app.get('/api/casting/candidates', (req, res) => {
    const roleId = req.query.roleId || store.listRoles()[0]?.id;
    if (!roleId) {
      return res.json({ success: true, role: null, candidates: [] });
    }
    const role = store.getRole(roleId);
    if (!role) {
      return res.status(404).json({ success: false, error: 'Роль не найдена' });
    }
    return res.json({
      success: true,
      role,
      candidates: store.listCandidates(roleId),
    });
  });

  app.post('/api/casting/candidates', (req, res) => {
    try {
      const candidate = store.addCandidate(req.body || {});
      res.status(201).json({ success: true, candidate });
    } catch (err) {
      res.status(400).json({ success: false, error: err.message });
    }
  });

  app.patch('/api/casting/candidates/:id', (req, res) => {
    const updated = store.updateCandidateNotes(req.params.id, req.body?.notes);
    if (!updated) {
      return res.status(404).json({ success: false, error: 'Кандидат не найден' });
    }
    return res.json({ success: true, candidate: updated });
  });

  app.delete('/api/casting/candidates/:id', (req, res) => {
    const deleted = store.deleteCandidate(req.params.id);
    if (!deleted) {
      return res.status(404).json({ success: false, error: 'Кандидат не найден' });
    }
    return res.json({ success: true });
  });

  app.use((err, req, res, next) => {
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({
          success: false,
          error: 'Файл слишком большой (максимум 10 МБ)',
        });
      }
      if (
        err.code === 'LIMIT_UNEXPECTED_FILE' ||
        err.code === 'LIMIT_FILE_COUNT'
      ) {
        return res.status(400).json({
          success: false,
          error: `Превышен лимит файлов в пакете (максимум ${MAX_BATCH_FILES})`,
        });
      }
      return res.status(400).json({ success: false, error: err.message });
    }
    if (err) {
      return res.status(400).json({ success: false, error: err.message });
    }
    next();
  });

  app.locals.store = store;
  return app;
}

module.exports = { createApp };
