const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');

const { createApp, parseActionsParam, parseDetectorsParam } = require('../server');

const VALID_PNG_BYTES = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
  0x08, 0x02, 0x00, 0x00, 0x00, 0x90, 0x77, 0x53,
  0xde, 0x00, 0x00, 0x00, 0x0c, 0x49, 0x44, 0x41,
  0x54, 0x08, 0xd7, 0x63, 0xf8, 0xcf, 0xc0, 0x00,
  0x00, 0x03, 0x01, 0x01, 0x00, 0x18, 0xdd, 0x8d,
  0xb0, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e,
  0x44, 0xae, 0x42, 0x60, 0x82,
]);

function startServer(handlerOrApp) {
  return new Promise((resolve) => {
    const srv = http.createServer(handlerOrApp);
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      resolve({
        server: srv,
        url: `http://127.0.0.1:${addr.port}`,
        close: () => new Promise((res) => srv.close(res)),
      });
    });
  });
}

test('parseActionsParam & parseDetectorsParam validate and deduplicate inputs', () => {
  assert.deepEqual(parseActionsParam(undefined), ['emotion', 'age', 'gender']);
  assert.deepEqual(parseActionsParam('emotion, age, emotion'), ['emotion', 'age']);
  assert.throws(() => parseActionsParam('race'), /Неподдерживаемый атрибут/);
  assert.deepEqual(parseDetectorsParam('yunet, mtcnn, yunet'), ['yunet', 'mtcnn']);
  assert.throws(() => parseDetectorsParam('invalid'), /Неподдерживаемый детектор/);
});

test('GET /api/health proxies Python service health and sets security headers', async () => {
  const pyStub = await startServer((req, res) => {
    if (req.url === '/health') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          status: 'ready',
          deepface_version: '0.0.96',
          tensorflow_version: '2.20.0',
          default_detector: 'yunet',
        })
      );
      return;
    }
    res.writeHead(404);
    res.end();
  });

  const app = createApp({ pythonServiceUrl: pyStub.url, remoteUpload: false, dbPath: ':memory:' });
  const nodeSrv = await startServer(app);

  try {
    const res = await fetch(`${nodeSrv.url}/api/health`);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(res.headers.get('x-frame-options'), 'SAMEORIGIN');
    const body = await res.json();
    assert.equal(body.status, 'ready');
    assert.equal(body.python.deepface_version, '0.0.96');
  } finally {
    app.locals.store.close();
    await nodeSrv.close();
    await pyStub.close();
  }
});

test('POST /api/analyze-face rejects spoofed image signature and invalid detector/actions', async () => {
  const pyStub = await startServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ status: 'ready' }));
  });

  const app = createApp({ pythonServiceUrl: pyStub.url, remoteUpload: false, dbPath: ':memory:' });
  const nodeSrv = await startServer(app);

  try {
    const spoofedForm = new FormData();
    spoofedForm.append('photo', new Blob([Buffer.from('plain-text')], { type: 'image/jpeg' }), 'fake.jpg');
    const spoofedRes = await fetch(`${nodeSrv.url}/api/analyze-face`, { method: 'POST', body: spoofedForm });
    assert.equal(spoofedRes.status, 400);

    const badDetForm = new FormData();
    badDetForm.append('photo', new Blob([VALID_PNG_BYTES], { type: 'image/png' }), 'test.png');
    badDetForm.append('detector', 'bad_detector');
    const badDetRes = await fetch(`${nodeSrv.url}/api/analyze-face`, { method: 'POST', body: badDetForm });
    assert.equal(badDetRes.status, 400);

    const badActForm = new FormData();
    badActForm.append('photo', new Blob([VALID_PNG_BYTES], { type: 'image/png' }), 'test.png');
    badActForm.append('actions', 'emotion,bogus');
    const badActRes = await fetch(`${nodeSrv.url}/api/analyze-face`, { method: 'POST', body: badActForm });
    assert.equal(badActRes.status, 400);
  } finally {
    app.locals.store.close();
    await nodeSrv.close();
    await pyStub.close();
  }
});

test('POST /api/analyze-batch, /api/benchmark-detectors, /api/verify-faces and /api/casting/* work end-to-end', async () => {
  const tempPathsSeen = [];

  const pyStub = await startServer((req, res) => {
    if (req.url === '/health') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ status: 'ready' }));
      return;
    }
    let raw = '';
    req.on('data', (c) => { raw += c; });
    req.on('end', () => {
      const payload = JSON.parse(raw || '{}');
      if (payload.image_path) tempPathsSeen.push(payload.image_path);
      if (payload.img1_path) tempPathsSeen.push(payload.img1_path, payload.img2_path);

      if (req.url === '/analyze') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
          success: true,
          count: 1,
          detector: payload.detector,
          actions: payload.actions,
          inference_ms: 15,
          faces: [{
            age: 26,
            gender: 'Woman',
            dominant_emotion: 'happy',
            emotion: { happy: 0.9, neutral: 0.1 },
            gender_scores: { Woman: 0.99, Man: 0.01 },
            confidence: 0.9,
            face_confidence: 0.98,
            region: { x: 1, y: 1, w: 10, h: 10 },
          }],
        }));
        return;
      }

      if (req.url === '/benchmark') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
          success: true,
          benchmarks: payload.detectors.map((d) => ({ detector: d, count: 1, inference_ms: 20 })),
        }));
        return;
      }

      if (req.url === '/verify') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
          success: true,
          verified: true,
          distance: 0.21,
          threshold: 0.3,
          similarity_pct: 78.5,
          model: payload.model,
          detector: payload.detector,
          facial_areas: { img1: { x: 1, y: 1, w: 10, h: 10 }, img2: { x: 1, y: 1, w: 10, h: 10 } },
          inference_ms: 42,
        }));
        return;
      }

      res.writeHead(404);
      res.end();
    });
  });

  const app = createApp({ pythonServiceUrl: pyStub.url, remoteUpload: false, dbPath: ':memory:' });
  const nodeSrv = await startServer(app);

  try {
    // 1. Batch
    const batchFd = new FormData();
    batchFd.append('photos', new Blob([VALID_PNG_BYTES], { type: 'image/png' }), 'a.png');
    batchFd.append('photos', new Blob([VALID_PNG_BYTES], { type: 'image/png' }), 'b.png');
    batchFd.append('targetEmotion', 'happy');
    const batchRes = await fetch(`${nodeSrv.url}/api/analyze-batch`, { method: 'POST', body: batchFd });
    assert.equal(batchRes.status, 200);
    assert.equal((await batchRes.json()).processed, 2);

    // 2. Benchmark
    const benchFd = new FormData();
    benchFd.append('photo', new Blob([VALID_PNG_BYTES], { type: 'image/png' }), 'a.png');
    benchFd.append('detectors', 'yunet,opencv');
    const benchRes = await fetch(`${nodeSrv.url}/api/benchmark-detectors`, { method: 'POST', body: benchFd });
    assert.equal(benchRes.status, 200);
    assert.equal((await benchRes.json()).benchmarks.length, 2);

    // 3. Verify
    const verFd = new FormData();
    verFd.append('photo1', new Blob([VALID_PNG_BYTES], { type: 'image/png' }), 'a.png');
    verFd.append('photo2', new Blob([VALID_PNG_BYTES], { type: 'image/png' }), 'b.png');
    verFd.append('model', 'Facenet512');
    const verRes = await fetch(`${nodeSrv.url}/api/verify-faces`, { method: 'POST', body: verFd });
    assert.equal(verRes.status, 200);
    assert.equal((await verRes.json()).verified, true);

    // 4. Casting SQLite API
    const rolesRes = await (await fetch(`${nodeSrv.url}/api/casting/roles`)).json();
    assert.equal(rolesRes.roles.length, 2);
    const saveCand = await fetch(`${nodeSrv.url}/api/casting/candidates`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        role_id: rolesRes.roles[1].id,
        name: 'Test Candidate',
        age: 26,
        gender: 'Woman',
        dominant_emotion: 'happy',
        emotion: { happy: 0.9 },
      }),
    });
    assert.equal(saveCand.status, 201);

    tempPathsSeen.forEach((p) => assert.equal(fs.existsSync(p), false));
  } finally {
    app.locals.store.close();
    await nodeSrv.close();
    await pyStub.close();
  }
});

test('Rate limiter blocks excess requests with 429', async () => {
  const pyStub = await startServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ status: 'ready' }));
  });

  const app = createApp({ pythonServiceUrl: pyStub.url, remoteUpload: false, rateLimitMax: 2, dbPath: ':memory:' });
  const nodeSrv = await startServer(app);

  try {
    for (let i = 0; i < 2; i += 1) {
      const r = await fetch(`${nodeSrv.url}/api/analyze-face`, { method: 'POST' });
      assert.equal(r.status, 400);
    }
    const blocked = await fetch(`${nodeSrv.url}/api/analyze-face`, { method: 'POST' });
    assert.equal(blocked.status, 429);
  } finally {
    app.locals.store.close();
    await nodeSrv.close();
    await pyStub.close();
  }
});
