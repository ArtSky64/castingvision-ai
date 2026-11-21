const path = require('path');
const fs = require('fs');
require('dotenv').config();

const ROOT_DIR = path.resolve(__dirname, '..');

const SUPPORTED_DETECTORS = ['yunet', 'retinaface', 'mtcnn', 'opencv', 'ssd'];
const SUPPORTED_ACTIONS = ['emotion', 'age', 'gender'];
const SUPPORTED_EMOTIONS = [
  'angry',
  'disgust',
  'fear',
  'happy',
  'neutral',
  'sad',
  'surprise',
];
const SUPPORTED_RECOGNITION_MODELS = [
  'SFace',
  'Facenet512',
  'ArcFace',
  'VGG-Face',
];
const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
]);

const PORT = Number(process.env.PORT) || 3000;
const PY_HOST = process.env.PY_HOST || '127.0.0.1';
const PY_PORT = Number(process.env.PY_PORT) || 5001;
const PYTHON_SERVICE_URL = (
  process.env.PYTHON_SERVICE_URL || `http://${PY_HOST}:${PY_PORT}`
).replace(/\/+$/, '');
const DEFAULT_DETECTOR = SUPPORTED_DETECTORS.includes(
  (process.env.DEFAULT_DETECTOR || '').toLowerCase()
)
  ? process.env.DEFAULT_DETECTOR.toLowerCase()
  : 'yunet';

const UPLOAD_DIR = path.join(ROOT_DIR, 'uploads');
const DATA_DIR = path.join(ROOT_DIR, 'data');
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');
const MAX_BATCH_FILES = 15;

function resolveDeepfaceHome() {
  const configured = process.env.DEEPFACE_HOME;
  if (!configured) {
    return path.join(ROOT_DIR, '.cache');
  }
  return path.isAbsolute(configured)
    ? configured
    : path.resolve(ROOT_DIR, configured);
}

function resolvePythonExecutable() {
  const venvPython =
    process.platform === 'win32'
      ? path.join(ROOT_DIR, 'venv', 'Scripts', 'python.exe')
      : path.join(ROOT_DIR, 'venv', 'bin', 'python');

  if (fs.existsSync(venvPython)) {
    return venvPython;
  }
  return process.platform === 'win32' ? 'python' : 'python3';
}

function resolveDbPath() {
  const configured = process.env.DB_PATH;
  if (!configured) {
    return path.join(DATA_DIR, 'castingvision.db');
  }
  return path.isAbsolute(configured)
    ? configured
    : path.resolve(ROOT_DIR, configured);
}

module.exports = {
  ROOT_DIR,
  PUBLIC_DIR,
  UPLOAD_DIR,
  DATA_DIR,
  PORT,
  PY_HOST,
  PY_PORT,
  PYTHON_SERVICE_URL,
  DEFAULT_DETECTOR,
  MAX_BATCH_FILES,
  SUPPORTED_DETECTORS,
  SUPPORTED_ACTIONS,
  SUPPORTED_EMOTIONS,
  SUPPORTED_RECOGNITION_MODELS,
  ALLOWED_MIME_TYPES,
  resolveDeepfaceHome,
  resolvePythonExecutable,
  resolveDbPath,
};
