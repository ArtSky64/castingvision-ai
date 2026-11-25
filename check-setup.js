#!/usr/bin/env node

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
require('dotenv').config();

const {
  resolveDeepfaceHome,
  resolvePythonExecutable,
} = require('./src/config');

console.log('🔍 Проверка окружения CastingVision...\n');

let hasErrors = false;

console.log('📂 Директории:');
for (const dir of ['public', 'python', 'src', 'uploads']) {
  const exists = fs.existsSync(path.join(__dirname, dir));
  console.log(`  ${exists ? '✅' : '❌'} ${dir}/`);
  if (!exists) hasErrors = true;
}

console.log('\n📄 Ключевые файлы:');
for (const file of [
  'server.js',
  'package.json',
  'requirements.txt',
  'src/app.js',
  'src/castingStore.js',
  'src/config.js',
  'src/pythonManager.js',
  'src/validators.js',
  'public/index.html',
  'public/i18n.js',
  'public/app.js',
  'public/styles.css',
  'python/face_analyzer.py',
  'python/inference_server.py',
]) {
  const full = path.join(__dirname, file);
  const exists = fs.existsSync(full);
  console.log(`  ${exists ? '✅' : '❌'} ${file}`);
  if (!exists) hasErrors = true;
}

console.log(`\n🔧 Node.js: ${process.version}`);
const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, 'package.json'), 'utf8'));
for (const dep of Object.keys({ ...pkg.dependencies, ...pkg.devDependencies })) {
  const installed = fs.existsSync(path.join(__dirname, 'node_modules', dep));
  console.log(`  ${installed ? '✅' : '❌'} npm:${dep}`);
  if (!installed) hasErrors = true;
}

const pythonExe = resolvePythonExecutable();
console.log(`\n🐍 Python: ${pythonExe}`);
const pyCheck = spawnSync(
  pythonExe,
  [
    '-c',
    'import deepface, tensorflow, cv2, flask, PIL; print(f"OK python={__import__(\'sys\').version.split()[0]} tf={tensorflow.__version__} deepface={deepface.__version__} cv2={cv2.__version__}")',
  ],
  {
    encoding: 'utf8',
    env: {
      ...process.env,
      TF_ENABLE_ONEDNN_OPTS: '0',
      TF_CPP_MIN_LOG_LEVEL: '3',
      DEEPFACE_HOME: resolveDeepfaceHome(),
    },
  }
);

if (pyCheck.status === 0) {
  console.log(`  ✅ ${pyCheck.stdout.trim()}`);
} else {
  console.log('  ❌ Ошибка импорта Python-зависимостей');
  if (pyCheck.stderr) console.log(`     ${pyCheck.stderr.trim()}`);
  hasErrors = true;
}

const weightsDir = path.join(resolveDeepfaceHome(), '.deepface', 'weights');
console.log(`\n📦 Кэш весов DeepFace (${weightsDir}):`);
if (fs.existsSync(weightsDir)) {
  const weights = fs.readdirSync(weightsDir).filter((f) => !f.endsWith('.part'));
  if (weights.length > 0) {
    weights.forEach((w) => {
      const sizeMb = (fs.statSync(path.join(weightsDir, w)).size / (1024 * 1024)).toFixed(1);
      console.log(`  ✅ ${w} (${sizeMb} MB)`);
    });
  } else {
    console.log('  ⚠️  Веса пока не загружены (скачаются автоматически при первом запуске)');
  }
} else {
  console.log('  ⚠️  Каталог весов ещё не создан (создастся при первом запуске)');
}

console.log('\n' + (hasErrors ? '❌ Обнаружены проблемы конфигурации.' : '✅ Окружение полностью готово к работе.'));
process.exit(hasErrors ? 1 : 0);
