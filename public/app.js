const FACE_COLORS = ['#10b981', '#06b6d4', '#f59e0b', '#8b5cf6', '#ec4899', '#3b82f6'];
const DETECTOR_BASE_LABELS = {
    yunet: 'YuNet',
    retinaface: 'RetinaFace',
    mtcnn: 'MTCNN',
    opencv: 'OpenCV Haar',
    ssd: 'SSD ResNet',
};
const RECOGNITION_BASE_LABELS = {
    Facenet512: 'Facenet512',
    SFace: 'SFace (ONNX)',
    ArcFace: 'ArcFace',
    'VGG-Face': 'VGG-Face',
};

const HISTORY_STORAGE_KEY = 'castingvision_history_v2';
const LANG_STORAGE_KEY = 'castingvision_lang';
const MAX_HISTORY_ITEMS = 8;
const MAX_BATCH_FILES = 15;
const LIVE_TIMELINE_POINTS = 30;

let currentLang = localStorage.getItem(LANG_STORAGE_KEY) === 'en' ? 'en' : 'ru';
let lastHealthPayload = null;
let activeTab = 'single';

// Shared header & controls
const engineStatus = document.getElementById('engineStatus');
const engineStatusText = document.getElementById('engineStatusText');
const errorBanner = document.getElementById('errorBanner');
const detectorSelect = document.getElementById('detectorSelect');
const attrEmotion = document.getElementById('attrEmotion');
const attrAge = document.getElementById('attrAge');
const attrGender = document.getElementById('attrGender');
const activeRoleSelect = document.getElementById('activeRoleSelect');
const boardCountBadge = document.getElementById('boardCountBadge');

const langButtons = document.querySelectorAll('.lang-btn');
const tabButtons = document.querySelectorAll('.tab-btn');
const tabPanels = {
    single: document.getElementById('tab-single'),
    batch: document.getElementById('tab-batch'),
    live: document.getElementById('tab-live'),
    verify: document.getElementById('tab-verify'),
    board: document.getElementById('tab-board'),
};

// Tab 1: Single Photo
const dropZone = document.getElementById('dropZone');
const photoInput = document.getElementById('photoInput');
const chooseFileBtn = document.getElementById('chooseFileBtn');
const startCameraBtn = document.getElementById('startCameraBtn');
const stopCameraBtn = document.getElementById('stopCameraBtn');
const cameraArea = document.getElementById('cameraArea');
const video = document.getElementById('video');
const captureBtn = document.getElementById('captureBtn');
const workspaceSection = document.getElementById('workspaceSection');
const imagePreview = document.getElementById('imagePreview');
const overlayCanvas = document.getElementById('overlayCanvas');
const loadingOverlay = document.getElementById('loadingOverlay');
const loadingText = document.getElementById('loadingText');
const metaStrip = document.getElementById('metaStrip');
const resultsContainer = document.getElementById('resultsContainer');
const clearBtn = document.getElementById('clearBtn');
const downloadBtn = document.getElementById('downloadBtn');
const downloadAnnotatedBtn = document.getElementById('downloadAnnotatedBtn');
const benchmarkBtn = document.getElementById('benchmarkBtn');
const analyzeBtn = document.getElementById('analyzeBtn');
const exportCsvBtn = document.getElementById('exportCsvBtn');
const copyJsonBtn = document.getElementById('copyJsonBtn');
const benchmarkCard = document.getElementById('benchmarkCard');
const closeBenchmarkBtn = document.getElementById('closeBenchmarkBtn');
const benchmarkTableBody = document.getElementById('benchmarkTableBody');
const historySection = document.getElementById('historySection');
const historyStrip = document.getElementById('historyStrip');
const clearHistoryBtn = document.getElementById('clearHistoryBtn');

// Tab 2: Batch Casting
const batchDropZone = document.getElementById('batchDropZone');
const targetEmotionSelect = document.getElementById('targetEmotionSelect');
const batchInput = document.getElementById('batchInput');
const chooseBatchBtn = document.getElementById('chooseBatchBtn');
const runBatchBtn = document.getElementById('runBatchBtn');
const batchSelectionSummary = document.getElementById('batchSelectionSummary');
const batchResultsCard = document.getElementById('batchResultsCard');
const batchResultsTitle = document.getElementById('batchResultsTitle');
const batchMetaStrip = document.getElementById('batchMetaStrip');
const batchResultsGrid = document.getElementById('batchResultsGrid');
const saveTopBatchBtn = document.getElementById('saveTopBatchBtn');
const exportBatchCsvBtn = document.getElementById('exportBatchCsvBtn');
const copyBatchJsonBtn = document.getElementById('copyBatchJsonBtn');

// Tab 3: Live Audition
const liveIntervalSelect = document.getElementById('liveIntervalSelect');
const liveTargetEmotionSelect = document.getElementById('liveTargetEmotionSelect');
const startLiveBtn = document.getElementById('startLiveBtn');
const stopLiveBtn = document.getElementById('stopLiveBtn');
const snapToSingleBtn = document.getElementById('snapToSingleBtn');
const liveVideo = document.getElementById('liveVideo');
const liveOverlayCanvas = document.getElementById('liveOverlayCanvas');
const livePlaceholder = document.getElementById('livePlaceholder');
const liveStatusPill = document.getElementById('liveStatusPill');
const timelineCanvas = document.getElementById('timelineCanvas');
const timelineLegend = document.getElementById('timelineLegend');
const liveSummary = document.getElementById('liveSummary');
const peakTakeBox = document.getElementById('peakTakeBox');
const peakTakeImg = document.getElementById('peakTakeImg');
const peakTakeTitle = document.getElementById('peakTakeTitle');
const peakTakeSubtitle = document.getElementById('peakTakeSubtitle');
const savePeakTakeBtn = document.getElementById('savePeakTakeBtn');
const inspectPeakTakeBtn = document.getElementById('inspectPeakTakeBtn');

// Tab 4: Face Verification
const verifyModelSelect = document.getElementById('verifyModelSelect');
const runVerifyBtn = document.getElementById('runVerifyBtn');
const verifyDrop1 = document.getElementById('verifyDrop1');
const verifyDrop2 = document.getElementById('verifyDrop2');
const verifyInput1 = document.getElementById('verifyInput1');
const verifyInput2 = document.getElementById('verifyInput2');
const chooseVerify1Btn = document.getElementById('chooseVerify1Btn');
const chooseVerify2Btn = document.getElementById('chooseVerify2Btn');
const verifyPreview1 = document.getElementById('verifyPreview1');
const verifyPreview2 = document.getElementById('verifyPreview2');
const verifyCanvas1 = document.getElementById('verifyCanvas1');
const verifyCanvas2 = document.getElementById('verifyCanvas2');
const verifyPlaceholder1 = document.getElementById('verifyPlaceholder1');
const verifyPlaceholder2 = document.getElementById('verifyPlaceholder2');
const verifyResultCard = document.getElementById('verifyResultCard');
const verifyVerdictBadge = document.getElementById('verifyVerdictBadge');
const verifyMetaStrip = document.getElementById('verifyMetaStrip');
const verifyDistanceLabel = document.getElementById('verifyDistanceLabel');
const verifyThresholdLabel = document.getElementById('verifyThresholdLabel');
const verifySimilarityFill = document.getElementById('verifySimilarityFill');

// Tab 5: Casting Board
const toggleRoleFormBtn = document.getElementById('toggleRoleFormBtn');
const createRoleForm = document.getElementById('createRoleForm');
const roleTitleInput = document.getElementById('roleTitleInput');
const roleDescInput = document.getElementById('roleDescInput');
const roleEmotionInput = document.getElementById('roleEmotionInput');
const roleGenderInput = document.getElementById('roleGenderInput');
const roleAgeMinInput = document.getElementById('roleAgeMinInput');
const roleAgeMaxInput = document.getElementById('roleAgeMaxInput');
const rolesList = document.getElementById('rolesList');
const boardRoleTitle = document.getElementById('boardRoleTitle');
const boardRoleBrief = document.getElementById('boardRoleBrief');
const boardFormulaHint = document.getElementById('boardFormulaHint');
const boardCandidatesList = document.getElementById('boardCandidatesList');
const exportBoardCsvBtn = document.getElementById('exportBoardCsvBtn');
const printBoardBtn = document.getElementById('printBoardBtn');

// App state
let currentBlob = null;
let currentFilename = 'photo.jpg';
let currentPreviewUrl = null;
let lastResult = null;
let activeFaceIndex = null;
let lastRenderedBoxRects = [];
let singleCameraStream = null;
let isAnalyzing = false;

let batchFiles = [];
let batchObjectUrls = [];
let lastBatchResult = null;

let liveStream = null;
let liveRunning = false;
let liveTimer = null;
let liveTimeline = [];
let liveFrameCount = 0;
let liveDominantCounts = {};
let lastLiveFaces = [];
let peakTake = null; // { score, emotionKey, blob, dataUrl, face, detector }

let verifyFile1 = null;
let verifyFile2 = null;
let verifyUrl1 = null;
let verifyUrl2 = null;
let lastVerifyResult = null;

let castingRoles = [];
let activeRoleId = null;
let currentBoardCandidates = [];

function dict() {
    return window.CV_I18N[currentLang] || window.CV_I18N.ru;
}

function formatEmotion(key) {
    return dict().emotions[key] || { label: key || '—', emoji: '🙂', color: '#10b981' };
}

function formatGender(face) {
    if (!face?.gender) return '—';
    const label = dict().genders[face.gender] || face.gender;
    const score = face.gender_scores?.[face.gender];
    return typeof score === 'number' ? `${label} (${(score * 100).toFixed(1)}%)` : label;
}

function setError(message) {
    if (!message) {
        errorBanner.hidden = true;
        errorBanner.textContent = '';
        return;
    }
    errorBanner.textContent = message;
    errorBanner.hidden = false;
}

function applyTranslations() {
    const t = dict();
    document.documentElement.lang = currentLang;
    document.querySelectorAll('[data-i18n]').forEach((el) => {
        const key = el.getAttribute('data-i18n');
        if (t[key]) el.textContent = t[key];
    });
    langButtons.forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.lang === currentLang);
    });
    renderTimelineLegend();
    if (lastHealthPayload) updateHealthDisplay(lastHealthPayload);
    if (lastResult) renderSingleResults(lastResult);
    if (lastBatchResult) renderBatchResults(lastBatchResult);
    if (lastVerifyResult) renderVerifyResult(lastVerifyResult);
    renderBoardState();
}

langButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
        currentLang = btn.dataset.lang === 'en' ? 'en' : 'ru';
        localStorage.setItem(LANG_STORAGE_KEY, currentLang);
        applyTranslations();
    });
});

function getSelectedActions() {
    const actions = [];
    if (attrEmotion.checked) actions.push('emotion');
    if (attrAge.checked) actions.push('age');
    if (attrGender.checked) actions.push('gender');
    return actions.length > 0 ? actions : ['emotion'];
}

[attrEmotion, attrAge, attrGender].forEach((box) => {
    box.addEventListener('change', () => {
        if (!attrEmotion.checked && !attrAge.checked && !attrGender.checked) {
            box.checked = true;
            setError(currentLang === 'en' ? 'Select at least one attribute.' : 'Выберите хотя бы один атрибут анализа.');
        } else {
            setError(null);
        }
    });
});

function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
}

function toCsvCell(val) {
    return `"${String(val ?? '').replace(/"/g, '""')}"`;
}

function downloadCsv(rows, filename) {
    const csv = '\uFEFF' + rows.map((row) => row.map(toCsvCell).join(',')).join('\r\n');
    downloadBlob(new Blob([csv], { type: 'text/csv;charset=utf-8;' }), filename);
}

async function copyText(text, btn) {
    try {
        await navigator.clipboard.writeText(text);
        const orig = btn.textContent;
        btn.textContent = 'OK!';
        setTimeout(() => {
            btn.textContent = orig;
        }, 1400);
    } catch {
        setError('Clipboard error');
    }
}

// Health polling
function updateHealthDisplay(data) {
    const t = dict();
    const py = data.python || {};

    if (py.cached_detectors) {
        Array.from(detectorSelect.options).forEach((opt) => {
            const base = DETECTOR_BASE_LABELS[opt.value] || opt.value;
            const cached = py.cached_detectors[opt.value];
            opt.textContent = cached ? base : `${base} (${currentLang === 'en' ? 'downloads on 1st use' : 'скачается при 1-м запуске'})`;
        });
    }

    if (py.cached_recognition_models) {
        Array.from(verifyModelSelect.options).forEach((opt) => {
            const base = RECOGNITION_BASE_LABELS[opt.value] || opt.value;
            const cached = py.cached_recognition_models[opt.value];
            opt.textContent = cached ? base : `${base} (${currentLang === 'en' ? 'downloads on 1st use' : 'скачается при 1-м запуске'})`;
        });
    }

    engineStatus.classList.remove('status-ready', 'status-loading', 'status-error');
    if (data.status === 'ready') {
        engineStatus.classList.add('status-ready');
        const dfVer = py.deepface_version ? `DeepFace ${py.deepface_version}` : 'DeepFace';
        const tfVer = py.tensorflow_version ? `TF ${py.tensorflow_version}` : 'TF';
        engineStatusText.textContent = `${t.engineReady} (${dfVer} • ${tfVer})`;
        return;
    }
    if (data.status === 'error') {
        engineStatus.classList.add('status-error');
        engineStatusText.textContent = t.engineError;
        return;
    }
    engineStatus.classList.add('status-loading');
    engineStatusText.textContent = data.status === 'warming' ? t.engineWarming : t.engineStarting;
}

async function pollHealth() {
    try {
        const res = await fetch('/api/health');
        const data = await res.json();
        lastHealthPayload = data;
        updateHealthDisplay(data);
        if (data.status === 'ready' || data.status === 'error') return;
        setTimeout(pollHealth, 2000);
    } catch {
        engineStatus.classList.remove('status-ready', 'status-loading');
        engineStatus.classList.add('status-error');
        engineStatusText.textContent = dict().engineOffline;
        setTimeout(pollHealth, 4000);
    }
}

// Tab switching
tabButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
        const target = btn.dataset.tab;
        if (target === activeTab) return;

        if (activeTab === 'single') stopSingleCamera();
        if (activeTab === 'live') stopLiveAudition();

        activeTab = target;
        tabButtons.forEach((b) => {
            const isActive = b.dataset.tab === target;
            b.classList.toggle('active', isActive);
            b.setAttribute('aria-selected', String(isActive));
        });
        Object.entries(tabPanels).forEach(([name, panel]) => {
            panel.hidden = name !== target;
        });
        setError(null);
        if (target === 'board') refreshCastingBoard();
        if (target === 'verify') {
            drawVerifyOverlay(verifyCanvas1, verifyPreview1, lastVerifyResult?.facial_areas?.img1, '#10b981');
            drawVerifyOverlay(verifyCanvas2, verifyPreview2, lastVerifyResult?.facial_areas?.img2, '#06b6d4');
        }
    });
});

// Shared canvas box renderer
function drawBoxesOnCanvas(canvas, mediaEl, faces, highlightIdx = null) {
    const ctx = canvas.getContext('2d');
    const displayW = mediaEl.clientWidth;
    const displayH = mediaEl.clientHeight;
    const natW = mediaEl.naturalWidth || mediaEl.videoWidth;
    const natH = mediaEl.naturalHeight || mediaEl.videoHeight;

    if (!displayW || !displayH || !natW || !natH) {
        canvas.width = 0;
        canvas.height = 0;
        return [];
    }

    const dpr = window.devicePixelRatio || 1;
    canvas.style.left = `${mediaEl.offsetLeft}px`;
    canvas.style.top = `${mediaEl.offsetTop}px`;
    canvas.style.width = `${displayW}px`;
    canvas.style.height = `${displayH}px`;
    canvas.width = Math.round(displayW * dpr);
    canvas.height = Math.round(displayH * dpr);

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, displayW, displayH);

    if (!Array.isArray(faces) || faces.length === 0) return [];

    const scaleX = displayW / natW;
    const scaleY = displayH / natH;
    const rects = [];

    faces.forEach((face, idx) => {
        const region = face.region;
        if (!region || !region.w || !region.h) return;

        const color = FACE_COLORS[idx % FACE_COLORS.length];
        const isHighlighted = highlightIdx === idx;
        const x = region.x * scaleX;
        const y = region.y * scaleY;
        const w = region.w * scaleX;
        const h = region.h * scaleY;
        rects.push({ idx, x, y, w, h });

        ctx.save();
        ctx.strokeStyle = color;
        ctx.lineWidth = isHighlighted ? 3.5 : 2.2;
        ctx.strokeRect(x, y, w, h);

        if (isHighlighted) {
            ctx.fillStyle = `${color}22`;
            ctx.fillRect(x, y, w, h);
        }

        for (const eyeKey of ['left_eye', 'right_eye']) {
            const pt = region[eyeKey];
            if (Array.isArray(pt) && pt.length === 2) {
                ctx.fillStyle = color;
                ctx.beginPath();
                ctx.arc(pt[0] * scaleX, pt[1] * scaleY, 2.5, 0, Math.PI * 2);
                ctx.fill();
            }
        }

        const emo = face.dominant_emotion ? formatEmotion(face.dominant_emotion) : null;
        const pct = Math.round((face.confidence || 0) * 100);
        const tag = emo ? `#${idx + 1} ${emo.label} ${pct}%` : `#${idx + 1} ${pct}%`;

        ctx.font = '600 12px Segoe UI, sans-serif';
        const pillW = ctx.measureText(tag).width + 14;
        const pillH = 22;
        const pillX = Math.max(0, Math.min(displayW - pillW, x));
        const pillY = y >= pillH + 4 ? y - pillH - 3 : y + 4;

        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.roundRect(pillX, pillY, pillW, pillH, 5);
        ctx.fill();

        ctx.fillStyle = '#061018';
        ctx.fillText(tag, pillX + 7, pillY + 15);
        ctx.restore();
    });

    return rects;
}

// ==========================================
// CASTING BOARD DATA & PERSISTENCE (SQLite)
// ==========================================
async function loadRoles() {
    try {
        const res = await fetch('/api/casting/roles');
        const data = await res.json();
        if (!data.success) return;
        castingRoles = data.roles || [];
        if (!activeRoleId || !castingRoles.some((r) => r.id === activeRoleId)) {
            activeRoleId = castingRoles[0]?.id || null;
        }
        renderRoleSelects();
        if (activeRoleId) await loadCandidatesForActiveRole();
    } catch {
        // Ignore on transient startup
    }
}

function renderRoleSelects() {
    activeRoleSelect.innerHTML = '';
    rolesList.innerHTML = '';

    castingRoles.forEach((role) => {
        const opt = document.createElement('option');
        opt.value = String(role.id);
        opt.textContent = `${role.title} (${formatEmotion(role.target_emotion).label})`;
        opt.selected = role.id === activeRoleId;
        activeRoleSelect.appendChild(opt);

        const item = document.createElement('div');
        item.className = role.id === activeRoleId ? 'role-item active' : 'role-item';
        item.addEventListener('click', () => {
            activeRoleId = role.id;
            renderRoleSelects();
            loadCandidatesForActiveRole();
        });

        const info = document.createElement('div');
        const titleEl = document.createElement('div');
        titleEl.className = 'role-item-title';
        titleEl.textContent = role.title;

        const emo = formatEmotion(role.target_emotion);
        const ageTxt =
            role.age_min || role.age_max
                ? ` • ${role.age_min ?? '?'}–${role.age_max ?? '?'}`
                : '';
        const genTxt = role.preferred_gender
            ? ` • ${dict().genders[role.preferred_gender] || role.preferred_gender}`
            : '';
        const metaEl = document.createElement('div');
        metaEl.className = 'role-item-meta';
        metaEl.textContent = `${emo.emoji} ${emo.label}${ageTxt}${genTxt} • ${role.candidates_count || 0}`;
        info.append(titleEl, metaEl);
        item.appendChild(info);

        if (castingRoles.length > 1) {
            const delBtn = document.createElement('button');
            delBtn.type = 'button';
            delBtn.className = 'btn btn-ghost btn-sm no-print';
            delBtn.textContent = '✕';
            delBtn.addEventListener('click', async (e) => {
                e.stopPropagation();
                await fetch(`/api/casting/roles/${role.id}`, { method: 'DELETE' });
                await loadRoles();
            });
            item.appendChild(delBtn);
        }

        rolesList.appendChild(item);
    });
}

activeRoleSelect.addEventListener('change', () => {
    activeRoleId = Number(activeRoleSelect.value);
    renderRoleSelects();
    loadCandidatesForActiveRole();
});

async function loadCandidatesForActiveRole() {
    if (!activeRoleId) return;
    try {
        const res = await fetch(`/api/casting/candidates?roleId=${activeRoleId}`);
        const data = await res.json();
        if (data.success) {
            currentBoardCandidates = data.candidates || [];
            boardCountBadge.textContent = String(currentBoardCandidates.length);
            renderBoardState();
        }
    } catch {
        // Ignore
    }
}

async function refreshCastingBoard() {
    await loadRoles();
}

async function saveCandidateToBoard({ name, filename, detector, face, thumbDataUrl, btn }) {
    if (!activeRoleId) {
        await loadRoles();
    }
    if (!activeRoleId) {
        setError('Сначала создайте роль кастинга.');
        return;
    }

    const res = await fetch('/api/casting/candidates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            role_id: activeRoleId,
            name,
            filename,
            detector,
            age: face.age,
            gender: face.gender,
            dominant_emotion: face.dominant_emotion,
            emotion: face.emotion || {},
            gender_scores: face.gender_scores || {},
            face_confidence: face.face_confidence,
            thumbnail_data_url: thumbDataUrl || '',
        }),
    });
    const data = await res.json();
    if (!res.ok || !data.success) {
        setError(data.error || 'Не удалось сохранить кандидата');
        return;
    }

    if (btn) {
        btn.textContent = dict().savedToBoard;
        btn.disabled = true;
    }
    await loadRoles();
}

function renderBoardState() {
    const role = castingRoles.find((r) => r.id === activeRoleId);
    if (!role) return;

    boardRoleTitle.textContent = role.title;
    boardRoleBrief.textContent = role.description || '';

    const emo = formatEmotion(role.target_emotion);
    const hasAge = role.age_min != null || role.age_max != null;
    const hasGender = role.preferred_gender === 'Woman' || role.preferred_gender === 'Man';
    const formulaParts = [`70% ${emo.label}`];
    if (hasAge) formulaParts.push(`20% ${currentLang === 'en' ? 'Age' : 'Возраст'} (${role.age_min ?? 0}–${role.age_max ?? 120})`);
    if (hasGender) formulaParts.push(`10% ${currentLang === 'en' ? 'Gender' : 'Пол'} (${dict().genders[role.preferred_gender] || role.preferred_gender})`);
    boardFormulaHint.textContent =
        (currentLang === 'en' ? 'Role Match Formula: ' : 'Формула индекса соответствия: ') +
        formulaParts.join(' + ');

    boardCandidatesList.innerHTML = '';
    if (currentBoardCandidates.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'empty-state';
        empty.textContent =
            currentLang === 'en'
                ? 'No candidates saved for this role yet. Analyze a photo or batch and click "Save to Board".'
                : 'Для этой роли пока нет сохранённых кандидатов. Проанализируйте фото, пакет или живую пробу и нажмите «В кастинг».';
        boardCandidatesList.appendChild(empty);
        return;
    }

    currentBoardCandidates.forEach((cand, idx) => {
        const card = document.createElement('article');
        card.className = 'board-candidate-card';

        if (cand.thumbnail_data_url) {
            const img = document.createElement('img');
            img.src = cand.thumbnail_data_url;
            img.alt = cand.name;
            card.appendChild(img);
        }

        const body = document.createElement('div');
        body.className = 'board-candidate-body';

        const top = document.createElement('div');
        top.className = 'board-candidate-top';

        const title = document.createElement('strong');
        title.textContent = `#${idx + 1} ${cand.name}`;

        const scorePill = document.createElement('span');
        scorePill.className = 'match-score-pill';
        scorePill.textContent = `Match: ${cand.role_match_score.toFixed(1)}%`;

        top.append(title, scorePill);

        const attrs = document.createElement('div');
        attrs.className = 'face-attributes';
        const emoInfo = cand.dominant_emotion ? formatEmotion(cand.dominant_emotion) : null;
        const chunks = [];
        if (emoInfo) chunks.push(`${emoInfo.emoji} ${emoInfo.label}`);
        if (cand.age != null) chunks.push(`~${cand.age}`);
        if (cand.gender) chunks.push(formatGender(cand));
        chunks.push(cand.detector);
        attrs.textContent = chunks.join(' • ');

        const notesRow = document.createElement('div');
        notesRow.className = 'notes-row no-print';

        const notesInput = document.createElement('input');
        notesInput.type = 'text';
        notesInput.className = 'text-input';
        notesInput.value = cand.notes || '';
        notesInput.placeholder = currentLang === 'en' ? 'Director note...' : 'Заметка режиссёра...';

        const saveNoteBtn = document.createElement('button');
        saveNoteBtn.type = 'button';
        saveNoteBtn.className = 'btn btn-ghost btn-sm';
        saveNoteBtn.textContent = '💾';
        saveNoteBtn.addEventListener('click', async () => {
            await fetch(`/api/casting/candidates/${cand.id}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ notes: notesInput.value }),
            });
            saveNoteBtn.textContent = '✓';
            setTimeout(() => {
                saveNoteBtn.textContent = '💾';
            }, 1200);
        });

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'btn btn-danger btn-sm';
        delBtn.textContent = '✕';
        delBtn.addEventListener('click', async () => {
            await fetch(`/api/casting/candidates/${cand.id}`, { method: 'DELETE' });
            await loadRoles();
        });

        notesRow.append(notesInput, saveNoteBtn, delBtn);
        body.append(top, attrs, notesRow);
        card.appendChild(body);
        boardCandidatesList.appendChild(card);
    });
}

toggleRoleFormBtn.addEventListener('click', () => {
    createRoleForm.hidden = !createRoleForm.hidden;
});

createRoleForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    setError(null);
    const res = await fetch('/api/casting/roles', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            title: roleTitleInput.value,
            description: roleDescInput.value,
            target_emotion: roleEmotionInput.value,
            preferred_gender: roleGenderInput.value || null,
            age_min: roleAgeMinInput.value ? Number(roleAgeMinInput.value) : null,
            age_max: roleAgeMaxInput.value ? Number(roleAgeMaxInput.value) : null,
        }),
    });
    const data = await res.json();
    if (!res.ok || !data.success) {
        setError(data.error || 'Ошибка создания роли');
        return;
    }
    createRoleForm.reset();
    createRoleForm.hidden = true;
    activeRoleId = data.role.id;
    await loadRoles();
});

exportBoardCsvBtn.addEventListener('click', () => {
    const role = castingRoles.find((r) => r.id === activeRoleId);
    if (!role || currentBoardCandidates.length === 0) return;
    const rows = [
        ['rank', 'role', 'name', 'match_score', 'dominant_emotion', 'age', 'gender', 'detector', 'notes'],
    ];
    currentBoardCandidates.forEach((c, i) => {
        rows.push([
            i + 1,
            role.title,
            c.name,
            c.role_match_score,
            c.dominant_emotion ?? '',
            c.age ?? '',
            c.gender ?? '',
            c.detector,
            c.notes ?? '',
        ]);
    });
    downloadCsv(rows, `casting-shortlist-role-${role.id}.csv`);
});

printBoardBtn.addEventListener('click', () => window.print());

// ==========================================
// TAB 1: SINGLE PHOTO INSPECTOR + BENCHMARK
// ==========================================
function setLoading(active, message) {
    isAnalyzing = active;
    loadingText.textContent = message || dict().analyzingText;
    loadingOverlay.hidden = !active;
    analyzeBtn.disabled = active;
    chooseFileBtn.disabled = active;
    captureBtn.disabled = active;
    benchmarkBtn.disabled = active;
}

function revokePreviewUrl() {
    if (currentPreviewUrl && currentPreviewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(currentPreviewUrl);
    }
    currentPreviewUrl = null;
}

function cropFaceToDataUrl(imgEl, region, size = 96) {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    if (!region || !region.w || !region.h || !imgEl.naturalWidth) return '';
    const padX = region.w * 0.12;
    const padY = region.h * 0.12;
    const sx = Math.max(0, region.x - padX);
    const sy = Math.max(0, region.y - padY);
    const sw = Math.min(imgEl.naturalWidth - sx, region.w + padX * 2);
    const sh = Math.min(imgEl.naturalHeight - sy, region.h + padY * 2);
    canvas.getContext('2d').drawImage(imgEl, sx, sy, sw, sh, 0, 0, size, size);
    return canvas.toDataURL('image/jpeg', 0.85);
}

function createFaceThumbnailCanvas(region) {
    const canvas = document.createElement('canvas');
    canvas.className = 'face-thumb';
    canvas.width = 96;
    canvas.height = 96;
    if (!region || !region.w || !region.h || !imagePreview.naturalWidth) return canvas;

    const padX = region.w * 0.12;
    const padY = region.h * 0.12;
    const sx = Math.max(0, region.x - padX);
    const sy = Math.max(0, region.y - padY);
    const sw = Math.min(imagePreview.naturalWidth - sx, region.w + padX * 2);
    const sh = Math.min(imagePreview.naturalHeight - sy, region.h + padY * 2);

    canvas.getContext('2d').drawImage(imagePreview, sx, sy, sw, sh, 0, 0, 96, 96);
    return canvas;
}

function renderSingleMeta(data) {
    metaStrip.innerHTML = '';
    const pills = [
        [currentLang === 'en' ? 'Faces' : 'Лиц', String(data.count ?? 0)],
        [currentLang === 'en' ? 'Detector' : 'Детектор', data.detector || detectorSelect.value],
        [currentLang === 'en' ? 'Actions' : 'Атрибуты', (data.actions || getSelectedActions()).join(', ')],
    ];
    if (data.image?.width && data.image?.height) {
        pills.push([currentLang === 'en' ? 'Size' : 'Размер', `${data.image.width}×${data.image.height}`]);
    }
    if (typeof data.inference_ms === 'number') {
        pills.push([currentLang === 'en' ? 'Inference' : 'Инференс', `${data.inference_ms} ms`]);
    }
    pills.forEach(([k, v]) => {
        const pill = document.createElement('span');
        pill.className = 'meta-pill';
        pill.textContent = `${k}: `;
        const strong = document.createElement('strong');
        strong.textContent = v;
        pill.appendChild(strong);
        metaStrip.appendChild(pill);
    });
    metaStrip.hidden = false;
}

function renderSingleResults(data) {
    lastResult = data;
    resultsContainer.innerHTML = '';
    renderSingleMeta(data);
    copyJsonBtn.hidden = false;
    benchmarkBtn.hidden = !currentBlob;
    exportCsvBtn.hidden = !data.faces || data.faces.length === 0;
    downloadAnnotatedBtn.hidden = !data.faces || data.faces.length === 0;

    if (!data.faces || data.faces.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'empty-state';
        empty.textContent =
            currentLang === 'en'
                ? 'No faces detected. Try clearer lighting or switch detector to RetinaFace / MTCNN.'
                : 'Лица на изображении не обнаружены. Попробуйте другое освещение или выберите RetinaFace / MTCNN.';
        resultsContainer.appendChild(empty);
        lastRenderedBoxRects = drawBoxesOnCanvas(overlayCanvas, imagePreview, [], null);
        return;
    }

    data.faces.forEach((face, idx) => {
        const color = FACE_COLORS[idx % FACE_COLORS.length];
        const card = document.createElement('article');
        card.className = 'face-card';
        card.dataset.faceIdx = String(idx);
        card.style.setProperty('--face-color', color);

        card.addEventListener('mouseenter', () => {
            activeFaceIndex = idx;
            card.classList.add('highlighted');
            lastRenderedBoxRects = drawBoxesOnCanvas(overlayCanvas, imagePreview, data.faces, activeFaceIndex);
        });
        card.addEventListener('mouseleave', () => {
            activeFaceIndex = null;
            card.classList.remove('highlighted');
            lastRenderedBoxRects = drawBoxesOnCanvas(overlayCanvas, imagePreview, data.faces, null);
        });

        const top = document.createElement('div');
        top.className = 'face-card-top';
        top.appendChild(createFaceThumbnailCanvas(face.region));

        const summary = document.createElement('div');
        summary.className = 'face-summary';

        const titleRow = document.createElement('div');
        titleRow.className = 'face-title-row';

        const leftTitle = document.createElement('div');
        leftTitle.style.display = 'flex';
        leftTitle.style.gap = '8px';
        leftTitle.style.alignItems = 'center';
        leftTitle.style.flexWrap = 'wrap';

        const title = document.createElement('span');
        title.className = 'face-index';
        title.textContent = `${currentLang === 'en' ? 'Face' : 'Лицо'} #${idx + 1}`;
        leftTitle.appendChild(title);

        if (face.dominant_emotion) {
            const emo = formatEmotion(face.dominant_emotion);
            const badge = document.createElement('span');
            badge.className = 'emotion-badge';
            badge.textContent = `${emo.emoji} ${emo.label} (${face.dominant_emotion})`;
            leftTitle.appendChild(badge);
        }

        const saveBtn = document.createElement('button');
        saveBtn.type = 'button';
        saveBtn.className = 'btn btn-primary btn-sm';
        saveBtn.textContent = dict().saveToBoard;
        saveBtn.addEventListener('click', () => {
            const baseName = currentFilename.replace(/\.[^.]+$/, '') || 'Actor';
            const candidateName = data.faces.length > 1 ? `${baseName} (#${idx + 1})` : baseName;
            const thumbDataUrl = cropFaceToDataUrl(imagePreview, face.region, 96);
            saveCandidateToBoard({
                name: candidateName,
                filename: currentFilename,
                detector: data.detector || detectorSelect.value,
                face,
                thumbDataUrl,
                btn: saveBtn,
            });
        });

        titleRow.append(leftTitle, saveBtn);

        const attrs = document.createElement('div');
        attrs.className = 'face-attributes';
        const addAttr = (label, value) => {
            const span = document.createElement('span');
            span.textContent = `${label}: `;
            const strong = document.createElement('strong');
            strong.textContent = value;
            span.appendChild(strong);
            attrs.appendChild(span);
        };
        if (face.age != null) addAttr(currentLang === 'en' ? 'Age' : 'Возраст', `~${Math.round(face.age)}`);
        if (face.gender) addAttr(currentLang === 'en' ? 'Gender' : 'Пол', formatGender(face));
        addAttr(
            currentLang === 'en' ? 'Detection' : 'Детекция',
            typeof face.face_confidence === 'number' ? `${(face.face_confidence * 100).toFixed(1)}%` : '—'
        );

        summary.append(titleRow, attrs);
        top.appendChild(summary);
        card.appendChild(top);

        if (face.emotion && Object.keys(face.emotion).length > 0) {
            const breakdown = document.createElement('div');
            breakdown.className = 'emotions-breakdown';

            Object.entries(face.emotion)
                .sort((a, b) => b[1] - a[1])
                .forEach(([emoKey, prob], eIdx) => {
                    const row = document.createElement('div');
                    row.className = eIdx === 0 ? 'emotion-row is-top' : 'emotion-row';

                    const meta = formatEmotion(emoKey);
                    const nameEl = document.createElement('span');
                    nameEl.className = 'emotion-name';
                    nameEl.textContent = `${meta.emoji} ${meta.label}`;

                    const track = document.createElement('div');
                    track.className = 'emotion-bar-track';
                    const fill = document.createElement('div');
                    fill.className = 'emotion-bar-fill';
                    fill.style.width = `${Math.max(0, Math.min(100, prob * 100)).toFixed(1)}%`;
                    track.appendChild(fill);

                    const pctEl = document.createElement('span');
                    pctEl.className = 'emotion-pct';
                    pctEl.textContent = `${(prob * 100).toFixed(1)}%`;

                    row.append(nameEl, track, pctEl);
                    breakdown.appendChild(row);
                });

            card.appendChild(breakdown);
        }

        resultsContainer.appendChild(card);
    });

    lastRenderedBoxRects = drawBoxesOnCanvas(overlayCanvas, imagePreview, data.faces, activeFaceIndex);
}

overlayCanvas.addEventListener('click', (e) => {
    if (!lastRenderedBoxRects.length) return;
    const rect = overlayCanvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const hit = lastRenderedBoxRects.find((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);
    if (!hit) return;

    activeFaceIndex = hit.idx;
    drawBoxesOnCanvas(overlayCanvas, imagePreview, lastResult?.faces || [], activeFaceIndex);
    const card = resultsContainer.querySelector(`.face-card[data-face-idx="${hit.idx}"]`);
    if (card) {
        resultsContainer.querySelectorAll('.face-card').forEach((c) => c.classList.remove('highlighted'));
        card.classList.add('highlighted');
        card.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
});

// Benchmark detectors on current photo
benchmarkBtn.addEventListener('click', async () => {
    if (!currentBlob || isAnalyzing) return;
    setError(null);
    setLoading(true, currentLang === 'en' ? 'Benchmarking detectors...' : 'Сравнение детекторов (YuNet / MTCNN / OpenCV)...');
    try {
        const fd = new FormData();
        fd.append('photo', currentBlob, currentFilename);
        fd.append('detectors', 'yunet,mtcnn,opencv');
        fd.append('actions', getSelectedActions().join(','));

        const res = await fetch('/api/benchmark-detectors', { method: 'POST', body: fd });
        const data = await res.json().catch(() => null);
        if (!res.ok || !data?.success) {
            throw new Error(data?.error || 'Benchmark failed');
        }

        benchmarkTableBody.innerHTML = '';
        (data.benchmarks || []).forEach((row) => {
            const tr = document.createElement('tr');
            const emo = row.dominant_emotion ? formatEmotion(row.dominant_emotion) : null;
            const emoStr = emo
                ? `${emo.emoji} ${emo.label} (${Math.round((row.emotion_confidence || 0) * 100)}%)`
                : '—';
            const ageGen =
                row.age != null || row.gender
                    ? `${row.age != null ? `~${row.age}` : '—'} / ${row.gender ? dict().genders[row.gender] || row.gender : '—'}`
                    : '—';

            [
                row.detector,
                String(row.count),
                row.face_confidence != null ? `${(row.face_confidence * 100).toFixed(1)}%` : '—',
                emoStr,
                ageGen,
                `${row.inference_ms} ms`,
            ].forEach((val) => {
                const td = document.createElement('td');
                td.textContent = val;
                tr.appendChild(td);
            });
            benchmarkTableBody.appendChild(tr);
        });
        benchmarkCard.hidden = false;
    } catch (err) {
        setError(err.message);
    } finally {
        setLoading(false);
    }
});

closeBenchmarkBtn.addEventListener('click', () => {
    benchmarkCard.hidden = true;
});

// Session History (restorable!)
function buildScaledPreviewDataUrl(maxSide = 420) {
    if (!imagePreview.naturalWidth) return '';
    const scale = Math.min(1, maxSide / Math.max(imagePreview.naturalWidth, imagePreview.naturalHeight));
    const w = Math.max(1, Math.round(imagePreview.naturalWidth * scale));
    const h = Math.max(1, Math.round(imagePreview.naturalHeight * scale));
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    c.getContext('2d').drawImage(imagePreview, 0, 0, w, h);
    return c.toDataURL('image/jpeg', 0.78);
}

function loadHistory() {
    try {
        return JSON.parse(localStorage.getItem(HISTORY_STORAGE_KEY) || '[]');
    } catch {
        return [];
    }
}

function renderHistory() {
    const items = loadHistory();
    historyStrip.innerHTML = '';
    historySection.hidden = items.length === 0;

    items.forEach((entry) => {
        const card = document.createElement('div');
        card.className = 'history-item';
        card.addEventListener('click', () => {
            if (!entry.previewDataUrl || !entry.result) return;
            revokePreviewUrl();
            currentBlob = null;
            currentFilename = entry.filename || 'history.jpg';
            currentPreviewUrl = entry.previewDataUrl;
            imagePreview.src = entry.previewDataUrl;
            workspaceSection.hidden = false;
            benchmarkCard.hidden = true;
            renderSingleResults(entry.result);
        });

        if (entry.previewDataUrl) {
            const img = document.createElement('img');
            img.src = entry.previewDataUrl;
            img.alt = entry.filename || 'history';
            card.appendChild(img);
        }

        const meta = document.createElement('div');
        meta.className = 'history-meta';
        const title = document.createElement('strong');
        title.textContent = entry.summary || '—';
        const line1 = document.createElement('span');
        line1.textContent = `${entry.filename || 'photo'} • ${entry.detector}`;
        const line2 = document.createElement('span');
        line2.textContent = `${entry.time} • ${entry.ms} ms`;

        meta.append(title, line1, line2);
        card.appendChild(meta);
        historyStrip.appendChild(card);
    });
}

function saveHistoryEntry(data) {
    const firstFace = data.faces?.[0];
    const emoLabel = firstFace?.dominant_emotion
        ? `${formatEmotion(firstFace.dominant_emotion).emoji} ${formatEmotion(firstFace.dominant_emotion).label}`
        : data.count > 0
        ? `Faces: ${data.count}`
        : currentLang === 'en' ? 'No faces' : 'Нет лиц';

    const previewDataUrl = imagePreview.complete && imagePreview.naturalWidth ? buildScaledPreviewDataUrl(420) : '';
    const entry = {
        filename: currentFilename,
        detector: data.detector,
        ms: data.inference_ms ?? 0,
        summary: data.count > 1 ? `${emoLabel} (+${data.count - 1})` : emoLabel,
        time: new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
        previewDataUrl,
        result: data,
    };

    try {
        const list = [entry, ...loadHistory()].slice(0, MAX_HISTORY_ITEMS);
        localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(list));
        renderHistory();
    } catch {
        // Ignore quota exceeded
    }
}

clearHistoryBtn.addEventListener('click', () => {
    localStorage.removeItem(HISTORY_STORAGE_KEY);
    renderHistory();
});

function loadPreviewFromBlob(blob, filename = 'photo.png') {
    revokePreviewUrl();
    currentBlob = blob;
    currentFilename = filename;
    lastResult = null;
    activeFaceIndex = null;
    benchmarkCard.hidden = true;
    copyJsonBtn.hidden = true;
    exportCsvBtn.hidden = true;
    downloadAnnotatedBtn.hidden = true;
    benchmarkBtn.hidden = true;
    metaStrip.hidden = true;
    metaStrip.innerHTML = '';
    resultsContainer.innerHTML = `<div class="empty-state">${dict().analyzingText}</div>`;

    currentPreviewUrl = URL.createObjectURL(blob);
    imagePreview.src = currentPreviewUrl;
    workspaceSection.hidden = false;
}

async function analyzeBlob(blob) {
    if (!blob || isAnalyzing) return;
    setError(null);
    const detector = detectorSelect.value;
    const actions = getSelectedActions();
    setLoading(true, `${dict().analyzingText} (${detector})`);

    try {
        const formData = new FormData();
        formData.append('photo', blob, currentFilename);
        formData.append('detector', detector);
        formData.append('actions', actions.join(','));

        const response = await fetch('/api/analyze-face', { method: 'POST', body: formData });
        const payload = await response.json().catch(() => null);
        if (!response.ok || !payload) {
            throw new Error(payload?.error || `HTTP ${response.status}`);
        }
        if (payload.error) throw new Error(payload.error);

        renderSingleResults(payload);
        saveHistoryEntry(payload);
    } catch (err) {
        setError(err.message);
        resultsContainer.innerHTML = `<div class="empty-state">${err.message}</div>`;
    } finally {
        setLoading(false);
    }
}

function handleSingleFile(file) {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
        setError('Выберите корректное изображение (JPEG, PNG или WebP).');
        return;
    }
    loadPreviewFromBlob(file, file.name || 'upload.jpg');
    analyzeBlob(file);
}

function stopSingleCamera() {
    if (singleCameraStream) {
        singleCameraStream.getTracks().forEach((t) => t.stop());
        singleCameraStream = null;
    }
    video.srcObject = null;
    cameraArea.hidden = true;
    stopCameraBtn.hidden = true;
    startCameraBtn.hidden = false;
}

chooseFileBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    photoInput.click();
});
photoInput.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (file) handleSingleFile(file);
    photoInput.value = '';
});

dropZone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropZone.classList.add('dragover');
});
dropZone.addEventListener('dragleave', () => dropZone.classList.remove('dragover'));
dropZone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropZone.classList.remove('dragover');
    const file = e.dataTransfer?.files?.[0];
    if (file) handleSingleFile(file);
});

window.addEventListener('paste', (e) => {
    if (activeTab !== 'single') return;
    for (const item of e.clipboardData?.items || []) {
        if (item.type.startsWith('image/')) {
            const file = item.getAsFile();
            if (file) {
                handleSingleFile(file);
                break;
            }
        }
    }
});

startCameraBtn.addEventListener('click', async () => {
    setError(null);
    try {
        singleCameraStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false });
        video.srcObject = singleCameraStream;
        cameraArea.hidden = false;
        stopCameraBtn.hidden = false;
        startCameraBtn.hidden = true;
    } catch (err) {
        setError(err.message);
    }
});
stopCameraBtn.addEventListener('click', stopSingleCamera);
captureBtn.addEventListener('click', () => {
    if (!singleCameraStream) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;
    canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob((blob) => {
        if (blob) {
            loadPreviewFromBlob(blob, 'webcam-snapshot.png');
            analyzeBlob(blob);
        }
    }, 'image/png');
});

analyzeBtn.addEventListener('click', () => {
    if (currentBlob) analyzeBlob(currentBlob);
});
detectorSelect.addEventListener('change', () => {
    if (activeTab === 'single' && currentBlob && !isAnalyzing) analyzeBlob(currentBlob);
});
clearBtn.addEventListener('click', () => {
    revokePreviewUrl();
    currentBlob = null;
    lastResult = null;
    activeFaceIndex = null;
    imagePreview.removeAttribute('src');
    overlayCanvas.width = 0;
    overlayCanvas.height = 0;
    workspaceSection.hidden = true;
    benchmarkCard.hidden = true;
    setError(null);
});
downloadBtn.addEventListener('click', () => {
    if (currentBlob) downloadBlob(currentBlob, currentFilename);
});
downloadAnnotatedBtn.addEventListener('click', () => {
    if (!imagePreview.naturalWidth || !lastResult?.faces) return;
    const w = imagePreview.naturalWidth;
    const h = imagePreview.naturalHeight;
    const out = document.createElement('canvas');
    out.width = w;
    out.height = h;
    const ctx = out.getContext('2d');
    ctx.drawImage(imagePreview, 0, 0, w, h);

    const fontSize = Math.max(14, Math.round(w / 55));
    const lineW = Math.max(2, Math.round(w / 320));
    lastResult.faces.forEach((face, idx) => {
        const r = face.region;
        if (!r || !r.w || !r.h) return;
        const color = FACE_COLORS[idx % FACE_COLORS.length];
        ctx.strokeStyle = color;
        ctx.lineWidth = lineW;
        ctx.strokeRect(r.x, r.y, r.w, r.h);

        const emo = face.dominant_emotion ? formatEmotion(face.dominant_emotion) : null;
        const pct = Math.round((face.confidence || 0) * 100);
        const tag = emo ? `#${idx + 1} ${emo.label} ${pct}%` : `#${idx + 1} ${pct}%`;
        ctx.font = `700 ${fontSize}px Segoe UI, sans-serif`;
        const pad = Math.round(fontSize * 0.55);
        const pillW = ctx.measureText(tag).width + pad * 2;
        const pillH = fontSize + pad;
        const pillX = Math.max(0, Math.min(w - pillW, r.x));
        const pillY = r.y >= pillH + 6 ? r.y - pillH - 4 : r.y + 4;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.roundRect(pillX, pillY, pillW, pillH, 6);
        ctx.fill();
        ctx.fillStyle = '#061018';
        ctx.fillText(tag, pillX + pad, pillY + fontSize);
    });
    out.toBlob((b) => {
        if (b) downloadBlob(b, 'castingvision-annotated.png');
    }, 'image/png');
});
copyJsonBtn.addEventListener('click', () => {
    if (lastResult) copyText(JSON.stringify(lastResult, null, 2), copyJsonBtn);
});
exportCsvBtn.addEventListener('click', () => {
    if (!lastResult?.faces?.length) return;
    const rows = [
        ['face_index', 'age', 'gender', 'face_confidence', 'dominant_emotion', 'emotion_confidence', 'angry', 'disgust', 'fear', 'happy', 'neutral', 'sad', 'surprise'],
    ];
    lastResult.faces.forEach((f, idx) => {
        const e = f.emotion || {};
        rows.push([
            idx + 1, f.age ?? '', f.gender ?? '', f.face_confidence ?? '',
            f.dominant_emotion ?? '', f.confidence ?? '',
            e.angry ?? '', e.disgust ?? '', e.fear ?? '', e.happy ?? '',
            e.neutral ?? '', e.sad ?? '', e.surprise ?? '',
        ]);
    });
    downloadCsv(rows, 'castingvision-analysis.csv');
});

imagePreview.addEventListener('load', () => {
    lastRenderedBoxRects = drawBoxesOnCanvas(overlayCanvas, imagePreview, lastResult?.faces || [], activeFaceIndex);
});
window.addEventListener('resize', () => {
    if (activeTab === 'single') {
        lastRenderedBoxRects = drawBoxesOnCanvas(overlayCanvas, imagePreview, lastResult?.faces || [], activeFaceIndex);
    } else if (activeTab === 'live') {
        drawBoxesOnCanvas(liveOverlayCanvas, liveVideo, lastLiveFaces, null);
    } else if (activeTab === 'verify') {
        drawVerifyOverlay(verifyCanvas1, verifyPreview1, lastVerifyResult?.facial_areas?.img1, '#10b981');
        drawVerifyOverlay(verifyCanvas2, verifyPreview2, lastVerifyResult?.facial_areas?.img2, '#06b6d4');
    }
});
new ResizeObserver(() => {
    if (activeTab === 'single') {
        lastRenderedBoxRects = drawBoxesOnCanvas(overlayCanvas, imagePreview, lastResult?.faces || [], activeFaceIndex);
    }
}).observe(imagePreview);

// ==========================================
// TAB 2: BATCH CASTING & RANKING
// ==========================================
function clearBatchUrls() {
    batchObjectUrls.forEach((u) => URL.revokeObjectURL(u));
    batchObjectUrls = [];
}

function setBatchFiles(fileList) {
    const selected = Array.from(fileList || []).filter((f) => f.type.startsWith('image/'));
    if (selected.length > MAX_BATCH_FILES) {
        setError(`Максимум ${MAX_BATCH_FILES} фото (взяты первые ${MAX_BATCH_FILES}).`);
    } else {
        setError(null);
    }
    batchFiles = selected.slice(0, MAX_BATCH_FILES);
    runBatchBtn.disabled = batchFiles.length === 0;
    batchSelectionSummary.textContent =
        batchFiles.length > 0
            ? `${batchFiles.length} file(s): ${batchFiles.map((f) => f.name).join(', ')}`
            : dict().noFilesSelected;
}

chooseBatchBtn.addEventListener('click', () => batchInput.click());
batchInput.addEventListener('change', (e) => {
    setBatchFiles(e.target.files);
    batchInput.value = '';
});
batchDropZone.addEventListener('dragover', (e) => {
    e.preventDefault();
    batchDropZone.classList.add('dragover');
});
batchDropZone.addEventListener('dragleave', () => batchDropZone.classList.remove('dragover'));
batchDropZone.addEventListener('drop', (e) => {
    e.preventDefault();
    batchDropZone.classList.remove('dragover');
    setBatchFiles(e.dataTransfer?.files);
});

runBatchBtn.addEventListener('click', async () => {
    if (batchFiles.length === 0) return;
    setError(null);
    runBatchBtn.disabled = true;
    chooseBatchBtn.disabled = true;

    try {
        const fd = new FormData();
        batchFiles.forEach((f) => fd.append('photos', f, f.name));
        fd.append('detector', detectorSelect.value);
        fd.append('actions', getSelectedActions().join(','));
        fd.append('targetEmotion', targetEmotionSelect.value);

        const res = await fetch('/api/analyze-batch', { method: 'POST', body: fd });
        const payload = await res.json().catch(() => null);
        if (!res.ok || !payload) throw new Error(payload?.error || `HTTP ${res.status}`);
        renderBatchResults(payload);
    } catch (err) {
        setError(err.message);
    } finally {
        runBatchBtn.disabled = batchFiles.length === 0;
        chooseBatchBtn.disabled = false;
    }
});

async function makeThumbFromFile(file, size = 96) {
    return new Promise((resolve) => {
        const url = URL.createObjectURL(file);
        const img = new Image();
        img.onload = () => {
            const c = document.createElement('canvas');
            c.width = size;
            c.height = size;
            const s = Math.max(size / img.naturalWidth, size / img.naturalHeight);
            c.getContext('2d').drawImage(img, (size - img.naturalWidth * s) / 2, (size - img.naturalHeight * s) / 2, img.naturalWidth * s, img.naturalHeight * s);
            URL.revokeObjectURL(url);
            resolve(c.toDataURL('image/jpeg', 0.8));
        };
        img.onerror = () => {
            URL.revokeObjectURL(url);
            resolve('');
        };
        img.src = url;
    });
}

function renderBatchResults(data) {
    lastBatchResult = data;
    clearBatchUrls();
    batchResultsGrid.innerHTML = '';
    batchMetaStrip.innerHTML = '';

    const targetMeta = formatEmotion(data.target_emotion);
    batchResultsTitle.textContent = `${targetMeta.emoji} ${targetMeta.label} (${data.target_emotion})`;

    [
        [currentLang === 'en' ? 'Files' : 'Файлов', String(data.processed)],
        [currentLang === 'en' ? 'Faces' : 'Найдено лиц', String(data.total_faces)],
        [currentLang === 'en' ? 'Detector' : 'Детектор', data.detector],
    ].forEach(([k, v]) => {
        const pill = document.createElement('span');
        pill.className = 'meta-pill';
        pill.textContent = `${k}: `;
        const s = document.createElement('strong');
        s.textContent = v;
        pill.appendChild(s);
        batchMetaStrip.appendChild(pill);
    });

    const fileMap = new Map(batchFiles.map((f) => [f.name, f]));

    (data.items || []).forEach((item) => {
        const card = document.createElement('article');
        card.className = 'batch-card';

        const media = document.createElement('div');
        media.className = 'batch-card-media';
        const srcFile = fileMap.get(item.filename);
        if (srcFile) {
            const url = URL.createObjectURL(srcFile);
            batchObjectUrls.push(url);
            const img = document.createElement('img');
            img.src = url;
            img.alt = item.filename;
            media.appendChild(img);
        }

        const rankBadge = document.createElement('span');
        rankBadge.className = 'rank-badge';
        rankBadge.textContent =
            item.count > 0 ? `#${item.rank} • ${(item.target_score * 100).toFixed(1)}%` : `#${item.rank} • 0`;
        media.appendChild(rankBadge);

        const body = document.createElement('div');
        body.className = 'batch-card-body';

        const nameEl = document.createElement('div');
        nameEl.className = 'batch-filename';
        nameEl.title = item.filename;
        nameEl.textContent = item.filename;
        body.appendChild(nameEl);

        if (item.count > 0 && item.best_face) {
            const bf = item.best_face;
            const attrs = document.createElement('div');
            attrs.className = 'face-attributes';
            const domMeta = bf.dominant_emotion ? formatEmotion(bf.dominant_emotion) : null;
            const parts = [];
            if (domMeta) parts.push(`${domMeta.emoji} ${domMeta.label}`);
            if (bf.age != null) parts.push(`~${bf.age}`);
            if (bf.gender) parts.push(dict().genders[bf.gender] || bf.gender);
            attrs.textContent = parts.join(' • ');
            body.appendChild(attrs);

            const track = document.createElement('div');
            track.className = 'emotion-bar-track';
            const fill = document.createElement('div');
            fill.className = 'emotion-bar-fill';
            fill.style.width = `${Math.max(0, Math.min(100, item.target_score * 100)).toFixed(1)}%`;
            track.appendChild(fill);
            body.appendChild(track);
        } else {
            const emptyEl = document.createElement('div');
            emptyEl.className = 'face-attributes';
            emptyEl.textContent = item.error || (currentLang === 'en' ? 'No faces detected' : 'Лица не обнаружены');
            body.appendChild(emptyEl);
        }

        card.append(media, body);
        batchResultsGrid.appendChild(card);
    });

    const hasValidFaces = (data.items || []).some((i) => i.count > 0 && i.best_face);
    saveTopBatchBtn.hidden = !hasValidFaces;
    exportBatchCsvBtn.hidden = false;
    copyBatchJsonBtn.hidden = false;
    batchResultsCard.hidden = false;
}

saveTopBatchBtn.addEventListener('click', async () => {
    if (!lastBatchResult?.items) return;
    const fileMap = new Map(batchFiles.map((f) => [f.name, f]));
    const topItems = lastBatchResult.items.filter((i) => i.count > 0 && i.best_face).slice(0, 3);
    saveTopBatchBtn.disabled = true;
    for (const item of topItems) {
        const srcFile = fileMap.get(item.filename);
        const thumb = srcFile ? await makeThumbFromFile(srcFile, 96) : '';
        await saveCandidateToBoard({
            name: item.filename.replace(/\.[^.]+$/, ''),
            filename: item.filename,
            detector: lastBatchResult.detector,
            face: item.best_face,
            thumbDataUrl: thumb,
        });
    }
    saveTopBatchBtn.textContent = dict().savedToBoard;
    setTimeout(() => {
        saveTopBatchBtn.textContent = dict().btnSaveTopBatch;
        saveTopBatchBtn.disabled = false;
    }, 1800);
});

copyBatchJsonBtn.addEventListener('click', () => {
    if (lastBatchResult) copyText(JSON.stringify(lastBatchResult, null, 2), copyBatchJsonBtn);
});
exportBatchCsvBtn.addEventListener('click', () => {
    if (!lastBatchResult?.items?.length) return;
    const rows = [['rank', 'filename', 'target_emotion', 'target_score', 'faces_count', 'dominant_emotion', 'age', 'gender']];
    lastBatchResult.items.forEach((item) => {
        const bf = item.best_face || {};
        rows.push([item.rank, item.filename, lastBatchResult.target_emotion, item.target_score, item.count, bf.dominant_emotion ?? '', bf.age ?? '', bf.gender ?? '']);
    });
    downloadCsv(rows, `castingvision-shortlist-${lastBatchResult.target_emotion}.csv`);
});

// ==========================================
// TAB 3: LIVE WEBCAM AUDITION + PEAK CAPTURE
// ==========================================
function renderTimelineLegend() {
    timelineLegend.innerHTML = '';
    Object.entries(dict().emotions).forEach(([, meta]) => {
        const item = document.createElement('span');
        item.className = 'legend-item';
        const swatch = document.createElement('span');
        swatch.className = 'legend-swatch';
        swatch.style.background = meta.color;
        item.append(swatch, document.createTextNode(`${meta.emoji} ${meta.label}`));
        timelineLegend.appendChild(item);
    });
}

function drawTimelineChart() {
    const ctx = timelineCanvas.getContext('2d');
    const w = timelineCanvas.width;
    const h = timelineCanvas.height;
    ctx.clearRect(0, 0, w, h);

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
    ctx.lineWidth = 1;
    [0.25, 0.5, 0.75].forEach((lvl) => {
        const y = h - lvl * (h - 20) - 10;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
    });

    if (liveTimeline.length < 2) return;
    const stepX = w / (LIVE_TIMELINE_POINTS - 1);
    Object.entries(dict().emotions).forEach(([emoKey, meta]) => {
        ctx.strokeStyle = meta.color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        liveTimeline.forEach((sample, idx) => {
            const x = idx * stepX;
            const y = h - Number(sample[emoKey] ?? 0) * (h - 20) - 10;
            if (idx === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
        });
        ctx.stroke();
    });
}

function updateLiveSummary(latestFaces) {
    const face = latestFaces[0];
    liveSummary.innerHTML = '';
    const card = document.createElement('div');
    card.className = 'empty-state';

    if (!face) {
        card.textContent = `${currentLang === 'en' ? 'Frames' : 'Кадров'}: ${liveFrameCount} • ${currentLang === 'en' ? 'No face in frame' : 'Лицо не найдено'}`;
        liveSummary.appendChild(card);
        return;
    }

    const dom = face.dominant_emotion ? formatEmotion(face.dominant_emotion) : null;
    const topTakeEmo = Object.entries(liveDominantCounts).sort((a, b) => b[1] - a[1])[0];
    const topTakeLabel = topTakeEmo ? `${formatEmotion(topTakeEmo[0]).emoji} ${formatEmotion(topTakeEmo[0]).label} (${topTakeEmo[1]})` : '—';

    const line1 = document.createElement('p');
    line1.textContent = dom
        ? `${currentLang === 'en' ? 'Now' : 'Сейчас'}: ${dom.emoji} ${dom.label} (${((face.confidence || 0) * 100).toFixed(1)}%)`
        : `Faces: ${latestFaces.length}`;
    const line2 = document.createElement('p');
    line2.textContent = `${currentLang === 'en' ? 'Frames' : 'Кадров'}: ${liveFrameCount} • ${currentLang === 'en' ? 'Top take emotion' : 'Лидирующая за пробу'}: ${topTakeLabel}`;
    card.append(line1, line2);
    liveSummary.appendChild(card);
}

async function runLiveLoop() {
    if (!liveRunning || !liveStream) return;
    if (liveVideo.readyState >= 2 && liveVideo.videoWidth > 0) {
        const capCanvas = document.createElement('canvas');
        const targetW = Math.min(640, liveVideo.videoWidth);
        const scale = targetW / liveVideo.videoWidth;
        capCanvas.width = targetW;
        capCanvas.height = Math.round(liveVideo.videoHeight * scale);
        capCanvas.getContext('2d').drawImage(liveVideo, 0, 0, capCanvas.width, capCanvas.height);

        const blob = await new Promise((resolve) => capCanvas.toBlob(resolve, 'image/jpeg', 0.85));
        if (blob && liveRunning) {
            try {
                const fd = new FormData();
                fd.append('photo', blob, 'live-frame.jpg');
                fd.append('detector', detectorSelect.value);
                fd.append('actions', getSelectedActions().join(','));

                const res = await fetch('/api/analyze-face', { method: 'POST', body: fd });
                const data = await res.json();
                if (res.ok && data.success && liveRunning) {
                    liveFrameCount += 1;
                    const invScale = liveVideo.videoWidth / capCanvas.width;
                    lastLiveFaces = (data.faces || []).map((f) => ({
                        ...f,
                        region: f.region
                            ? {
                                  ...f.region,
                                  x: Math.round(f.region.x * invScale),
                                  y: Math.round(f.region.y * invScale),
                                  w: Math.round(f.region.w * invScale),
                                  h: Math.round(f.region.h * invScale),
                                  left_eye: f.region.left_eye
                                      ? [Math.round(f.region.left_eye[0] * invScale), Math.round(f.region.left_eye[1] * invScale)]
                                      : undefined,
                                  right_eye: f.region.right_eye
                                      ? [Math.round(f.region.right_eye[0] * invScale), Math.round(f.region.right_eye[1] * invScale)]
                                      : undefined,
                              }
                            : {},
                    }));

                    drawBoxesOnCanvas(liveOverlayCanvas, liveVideo, lastLiveFaces, null);
                    liveStatusPill.textContent = `${data.inference_ms ?? 0} ms • ${data.count}`;

                    const primary = lastLiveFaces[0];
                    if (primary?.emotion && Object.keys(primary.emotion).length > 0) {
                        liveTimeline.push(primary.emotion);
                        if (liveTimeline.length > LIVE_TIMELINE_POINTS) liveTimeline.shift();
                        if (primary.dominant_emotion) {
                            liveDominantCounts[primary.dominant_emotion] =
                                (liveDominantCounts[primary.dominant_emotion] || 0) + 1;
                        }
                        drawTimelineChart();

                        const targetKey = liveTargetEmotionSelect.value;
                        const targetScore = Number(primary.emotion[targetKey] ?? 0);
                        if (!peakTake || targetScore > peakTake.score) {
                            const dataUrl = capCanvas.toDataURL('image/jpeg', 0.85);
                            peakTake = {
                                score: targetScore,
                                emotionKey: targetKey,
                                blob,
                                dataUrl,
                                face: primary,
                                detector: data.detector,
                            };
                            const emo = formatEmotion(targetKey);
                            peakTakeImg.src = dataUrl;
                            peakTakeTitle.textContent = `${currentLang === 'en' ? 'Peak Take' : 'Пиковый дубль'}: ${emo.emoji} ${emo.label}`;
                            peakTakeSubtitle.textContent = `${(targetScore * 100).toFixed(1)}% (frame #${liveFrameCount})`;
                            peakTakeBox.hidden = false;
                        }
                    }
                    updateLiveSummary(lastLiveFaces);
                }
            } catch {
                liveStatusPill.textContent = 'Frame error';
            }
        }
    }

    if (liveRunning) {
        const delay = Number(liveIntervalSelect.value) || 800;
        liveTimer = setTimeout(runLiveLoop, delay);
    }
}

function stopLiveAudition() {
    liveRunning = false;
    if (liveTimer) {
        clearTimeout(liveTimer);
        liveTimer = null;
    }
    if (liveStream) {
        liveStream.getTracks().forEach((t) => t.stop());
        liveStream = null;
    }
    liveVideo.srcObject = null;
    liveOverlayCanvas.width = 0;
    liveOverlayCanvas.height = 0;
    lastLiveFaces = [];
    livePlaceholder.hidden = false;
    startLiveBtn.hidden = false;
    stopLiveBtn.hidden = true;
    snapToSingleBtn.hidden = true;
    liveStatusPill.textContent = dict().statusWaiting;
}

startLiveBtn.addEventListener('click', async () => {
    setError(null);
    try {
        liveStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false });
        liveVideo.srcObject = liveStream;
        livePlaceholder.hidden = true;
        startLiveBtn.hidden = true;
        stopLiveBtn.hidden = false;
        snapToSingleBtn.hidden = false;
        liveTimeline = [];
        liveFrameCount = 0;
        liveDominantCounts = {};
        peakTake = null;
        peakTakeBox.hidden = true;
        liveRunning = true;
        liveStatusPill.textContent = '...';
        drawTimelineChart();
        runLiveLoop();
    } catch (err) {
        setError(err.message);
    }
});
stopLiveBtn.addEventListener('click', stopLiveAudition);

savePeakTakeBtn.addEventListener('click', () => {
    if (!peakTake) return;
    saveCandidateToBoard({
        name: `Live-${peakTake.emotionKey}-${Math.round(peakTake.score * 100)}%`,
        filename: 'live-peak-take.jpg',
        detector: peakTake.detector,
        face: peakTake.face,
        thumbDataUrl: peakTake.dataUrl,
        btn: savePeakTakeBtn,
    });
});

inspectPeakTakeBtn.addEventListener('click', () => {
    if (!peakTake?.blob) return;
    stopLiveAudition();
    document.querySelector('.tab-btn[data-tab="single"]').click();
    loadPreviewFromBlob(peakTake.blob, 'live-peak-take.jpg');
    analyzeBlob(peakTake.blob);
});

snapToSingleBtn.addEventListener('click', () => {
    if (!liveStream || !liveVideo.videoWidth) return;
    const c = document.createElement('canvas');
    c.width = liveVideo.videoWidth;
    c.height = liveVideo.videoHeight;
    c.getContext('2d').drawImage(liveVideo, 0, 0, c.width, c.height);
    c.toBlob((blob) => {
        if (!blob) return;
        stopLiveAudition();
        document.querySelector('.tab-btn[data-tab="single"]').click();
        loadPreviewFromBlob(blob, 'live-audition-snap.png');
        analyzeBlob(blob);
    }, 'image/png');
});

// ==========================================
// TAB 4: FACE VERIFICATION (ACTOR / DOUBLE)
// ==========================================
function drawVerifyOverlay(canvas, imgEl, region, color) {
    if (!imgEl.naturalWidth || !imgEl.clientWidth) {
        canvas.width = 0;
        canvas.height = 0;
        return;
    }
    const displayW = imgEl.clientWidth;
    const displayH = imgEl.clientHeight;
    const dpr = window.devicePixelRatio || 1;
    canvas.style.left = `${imgEl.offsetLeft}px`;
    canvas.style.top = `${imgEl.offsetTop}px`;
    canvas.style.width = `${displayW}px`;
    canvas.style.height = `${displayH}px`;
    canvas.width = Math.round(displayW * dpr);
    canvas.height = Math.round(displayH * dpr);

    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, displayW, displayH);

    if (!region || !region.w || !region.h) return;
    const sx = displayW / imgEl.naturalWidth;
    const sy = displayH / imgEl.naturalHeight;
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
    ctx.strokeRect(region.x * sx, region.y * sy, region.w * sx, region.h * sy);
}

function setVerifySlot(slotIdx, file) {
    if (!file || !file.type.startsWith('image/')) return;
    lastVerifyResult = null;
    verifyResultCard.hidden = true;

    if (slotIdx === 1) {
        if (verifyUrl1) URL.revokeObjectURL(verifyUrl1);
        verifyFile1 = file;
        verifyUrl1 = URL.createObjectURL(file);
        verifyPreview1.src = verifyUrl1;
        verifyPreview1.hidden = false;
        verifyPlaceholder1.hidden = true;
        verifyCanvas1.width = 0;
    } else {
        if (verifyUrl2) URL.revokeObjectURL(verifyUrl2);
        verifyFile2 = file;
        verifyUrl2 = URL.createObjectURL(file);
        verifyPreview2.src = verifyUrl2;
        verifyPreview2.hidden = false;
        verifyPlaceholder2.hidden = true;
        verifyCanvas2.width = 0;
    }
    runVerifyBtn.disabled = !(verifyFile1 && verifyFile2);
}

chooseVerify1Btn.addEventListener('click', () => verifyInput1.click());
chooseVerify2Btn.addEventListener('click', () => verifyInput2.click());
verifyInput1.addEventListener('change', (e) => {
    if (e.target.files?.[0]) setVerifySlot(1, e.target.files[0]);
    verifyInput1.value = '';
});
verifyInput2.addEventListener('change', (e) => {
    if (e.target.files?.[0]) setVerifySlot(2, e.target.files[0]);
    verifyInput2.value = '';
});

[
    [verifyDrop1, 1],
    [verifyDrop2, 2],
].forEach(([zone, idx]) => {
    zone.addEventListener('dragover', (e) => {
        e.preventDefault();
        zone.classList.add('dragover');
    });
    zone.addEventListener('dragleave', () => zone.classList.remove('dragover'));
    zone.addEventListener('drop', (e) => {
        e.preventDefault();
        zone.classList.remove('dragover');
        const file = e.dataTransfer?.files?.[0];
        if (file) setVerifySlot(idx, file);
    });
});

function renderVerifyResult(data) {
    lastVerifyResult = data;
    verifyResultCard.hidden = false;
    verifyVerdictBadge.classList.remove('match', 'mismatch');

    if (data.verified) {
        verifyVerdictBadge.classList.add('match');
        verifyVerdictBadge.textContent =
            currentLang === 'en'
                ? `✅ Match Verified (${data.similarity_pct}%)`
                : `✅ Совпадение подтверждено (${data.similarity_pct}%)`;
    } else {
        verifyVerdictBadge.classList.add('mismatch');
        verifyVerdictBadge.textContent =
            currentLang === 'en'
                ? `❌ Different Persons (${data.similarity_pct}%)`
                : `❌ Разные люди (${data.similarity_pct}%)`;
    }

    verifyMetaStrip.innerHTML = '';
    [
        [currentLang === 'en' ? 'Model' : 'Модель', data.model],
        [currentLang === 'en' ? 'Detector' : 'Детектор', data.detector],
        [currentLang === 'en' ? 'Time' : 'Время', `${data.inference_ms} ms`],
    ].forEach(([k, v]) => {
        const pill = document.createElement('span');
        pill.className = 'meta-pill';
        pill.textContent = `${k}: `;
        const s = document.createElement('strong');
        s.textContent = v;
        pill.appendChild(s);
        verifyMetaStrip.appendChild(pill);
    });

    verifyDistanceLabel.textContent = `${currentLang === 'en' ? 'Cosine distance' : 'Косинусная дистанция'}: ${data.distance}`;
    verifyThresholdLabel.textContent = `${currentLang === 'en' ? 'Threshold' : 'Порог'}: ${data.threshold}`;
    verifySimilarityFill.style.width = `${Math.max(0, Math.min(100, data.similarity_pct)).toFixed(1)}%`;

    drawVerifyOverlay(verifyCanvas1, verifyPreview1, data.facial_areas?.img1, '#10b981');
    drawVerifyOverlay(verifyCanvas2, verifyPreview2, data.facial_areas?.img2, '#06b6d4');
}

runVerifyBtn.addEventListener('click', async () => {
    if (!verifyFile1 || !verifyFile2) return;
    setError(null);
    runVerifyBtn.disabled = true;
    runVerifyBtn.textContent = currentLang === 'en' ? 'Comparing...' : 'Сравниваю...';
    try {
        const fd = new FormData();
        fd.append('photo1', verifyFile1, verifyFile1.name);
        fd.append('photo2', verifyFile2, verifyFile2.name);
        fd.append('model', verifyModelSelect.value);
        fd.append('detector', detectorSelect.value);

        const res = await fetch('/api/verify-faces', { method: 'POST', body: fd });
        const data = await res.json().catch(() => null);
        if (!res.ok || !data?.success) {
            throw new Error(data?.error || `HTTP ${res.status}`);
        }
        renderVerifyResult(data);
    } catch (err) {
        setError(err.message);
    } finally {
        runVerifyBtn.disabled = !(verifyFile1 && verifyFile2);
        runVerifyBtn.textContent = dict().btnRunVerify;
    }
});

// Init
applyTranslations();
renderHistory();
loadRoles();
pollHealth();
