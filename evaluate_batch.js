const fs = require('fs');
const path = require('path');
const axios = require('axios');
require('dotenv').config();

const PORT = Number(process.env.PORT) || 3000;
const DETECTOR = process.argv[2] || process.env.DEFAULT_DETECTOR || 'yunet';
const TEST_DIR = path.join(__dirname, 'test_images');

async function main() {
  if (!fs.existsSync(TEST_DIR)) {
    fs.mkdirSync(TEST_DIR, { recursive: true });
    console.log('Создан каталог ./test_images. Поместите туда .jpg/.png/.webp фото и запустите снова.');
    process.exit(0);
  }

  const files = fs
    .readdirSync(TEST_DIR)
    .filter((f) => /\.(jpg|jpeg|png|webp)$/i.test(f));

  if (files.length === 0) {
    console.log('Нет изображений в ./test_images');
    process.exit(0);
  }

  console.log(`Найдено ${files.length} изображений. Детектор: ${DETECTOR}\n`);

  const emotionCounts = {};
  let totalFaces = 0;
  let totalInferenceMs = 0;
  const errors = [];

  for (const fileName of files) {
    const filePath = path.join(TEST_DIR, fileName);
    try {
      const buffer = await fs.promises.readFile(filePath);
      const form = new FormData();
      form.append('photo', new Blob([buffer]), fileName);
      form.append('detector', DETECTOR);

      const response = await axios.post(
        `http://127.0.0.1:${PORT}/api/analyze-face`,
        form,
        { timeout: 60000 }
      );
      const result = response.data;

      if (result.faces && result.faces.length > 0) {
        totalFaces += result.faces.length;
        totalInferenceMs += result.inference_ms || 0;
        const summary = result.faces
          .map((face, i) => {
            const emo = face.dominant_emotion || 'unknown';
            emotionCounts[emo] = (emotionCounts[emo] || 0) + 1;
            return `#${i + 1}:${emo}(${(face.confidence * 100).toFixed(0)}%, age=${face.age})`;
          })
          .join(', ');
        console.log(`✅ ${fileName}: [${summary}] (${result.inference_ms} мс)`);
      } else {
        console.log(`⚪ ${fileName}: лица не обнаружены`);
      }
    } catch (err) {
      errors.push({ file: fileName, error: err.message });
      console.log(`❌ ${fileName}: ${err.message}`);
    }
  }

  console.log('\n=== Итоги пакета ===');
  console.log('Обработано файлов:', files.length);
  console.log('Всего найдено лиц:', totalFaces);
  console.log('Суммарное время инференса (мс):', totalInferenceMs);
  console.log('Распределение эмоций:', emotionCounts);
  if (errors.length > 0) {
    console.log('Ошибки:', errors);
    process.exitCode = 1;
  }
}

main();
