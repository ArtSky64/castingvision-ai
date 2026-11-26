# CastingVision — AI Casting & Facial Emotion Studio

Полноценная веб-платформа компьютерного зрения для кастинга и анализа портретных фотографий. Объединяет реальный нейросетевой анализ эмоций, возраста и пола, A/B бенчмарк детекторов, сверку актёров/дублёров по векторным эмбеддингам и постоянную доску кастинга на SQLite — без заглушек, рандомных fallback'ов и ручной подкрутки весов.

## Ключевые возможности

- **5 режимов работы в едином интерфейсе (RU / EN переключение)**:
  1. **Фото-анализ**: drag & drop, `Ctrl+V`, выбор файла, снимок с веб-камеры, интерактивный `<canvas>` с рамками лиц и точками глаз (клик по рамке подсвечивает карточку), клиентский кроп портретов, скачивание аннотированного PNG, экспорт CSV/JSON и кликабельная история сессии.
  2. **Пакетный кастинг**: загрузка до 15 фото за один запрос (`POST /api/analyze-batch`), ранжирование по реальной вероятности целевой эмоции и сохранение лучших кандидатов на доску кастинга.
  3. **Живая проба (Live Webcam)**: потоковый анализ кадров с веб-камеры с рамками поверх видео, таймлайном 7 эмоций за последние 30 кадров и автозахватом **пикового кадра** по целевой эмоции.
  4. **Сверка актёров / Дублёр**: сравнение двух фото по лицевым эмбеддингам (`Facenet512`, `SFace`, `ArcFace`, `VGG-Face`), косинусная дистанция vs порог модели, процент схожести и подсветка лиц на обоих портретах (`POST /api/verify-faces`).
  5. **Доска кастинга (SQLite)**: создание брифов ролей (целевая эмоция, диапазон возраста, пол), прозрачный **Role Match Score** по детерминированной формуле, заметки режиссёра, экспорт CSV и печать / PDF-шорт-лист.
- **A/B бенчмарк детекторов**: кнопка `⚡ Сравнить детекторы` (`POST /api/benchmark-detectors`) запускает текущее фото через `YuNet`, `MTCNN` и `OpenCV Haar` и сравнивает задержку (`ms`), количество найденных лиц и уверенность.
- **Честный и защищённый ML-пайплайн**:
  - Оригинальные модели DeepFace (`Emotion`, `Age`, `Gender`, `Facenet512`, `SFace`). При отсутствии лиц возвращается `count: 0`.
  - Нормализация EXIF-ориентации и не-ASCII путей через Pillow, защита от decompression-bomb (`Image.MAX_IMAGE_PIXELS`), проверка magic bytes (`JPEG`/`PNG`/`WebP`), sliding-window rate limiter, security headers и удаление временных файлов в `finally`.

## Архитектура

```text
Browser (public/index.html, styles.css, i18n.js, app.js)
   │  /api/analyze-face  •  /api/analyze-batch  •  /api/verify-faces
   │  /api/benchmark-detectors  •  /api/casting/*  •  /api/health
   ▼
Node.js + Express Gateway (server.js -> src/app.js)
   ├── src/validators.js     (magic bytes, params validation, rate limiter)
   ├── src/castingStore.js   (node:sqlite persistence + Role Match Score)
   └── src/pythonManager.js  (local worker supervisor / Docker HTTP client)
   ▼
Python Inference Service (python/inference_server.py -> face_analyzer.py)
   │  Persistent Flask + ThreadingLock • DeepFace + TensorFlow + OpenCV
   └── /analyze  •  /benchmark  •  /verify  •  /health
```

## Быстрый старт

### Локально (Node.js >= 22 + Python 3.10/3.11)

```bash
cp .env.example .env
npm install
```

Настройте Python `venv`:

```powershell
python -m venv venv
.\venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements.txt
```

Проверка окружения и запуск:

```bash
npm run check
npm start
```

Откройте `http://localhost:3000`.

### Docker Compose

```bash
docker compose up --build
```

Поднимаются два изолированных сервиса (`inference` на порту `5001` с общим томом моделей + `api` на порту `3000` с томом SQLite `casting_data`).

## Тесты

```bash
# Node.js интеграционные и SQLite тесты
npm test

# Python unit и ML тесты
.\venv\Scripts\python.exe -m pytest tests\test_analyzer.py -v
```
