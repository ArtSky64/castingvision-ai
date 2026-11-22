const fs = require('fs');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');
const { SUPPORTED_EMOTIONS, resolveDbPath } = require('./config');

function computeRoleMatchScore(candidate, role) {
  const emotionMap = candidate.emotion || {};
  const targetEmotion = role.target_emotion || 'happy';
  const emotionProb = Math.max(0, Math.min(1, Number(emotionMap[targetEmotion] ?? 0)));

  const hasAgeConstraint =
    role.age_min !== null && role.age_min !== undefined ||
    role.age_max !== null && role.age_max !== undefined;
  const hasGenderConstraint =
    role.preferred_gender === 'Woman' || role.preferred_gender === 'Man';

  const parts = [];
  let weightedSum = 0;
  let totalWeight = 0;

  const emotionWeight = 0.7;
  weightedSum += emotionProb * emotionWeight;
  totalWeight += emotionWeight;
  parts.push({
    criterion: 'emotion',
    weight: emotionWeight,
    value: Number((emotionProb * 100).toFixed(1)),
  });

  if (hasAgeConstraint && candidate.age !== null && candidate.age !== undefined) {
    const age = Number(candidate.age);
    const min = role.age_min ?? 0;
    const max = role.age_max ?? 120;
    let ageFit = 1.0;
    if (age < min) ageFit = Math.max(0, 1 - (min - age) / 15);
    else if (age > max) ageFit = Math.max(0, 1 - (age - max) / 15);

    const ageWeight = 0.2;
    weightedSum += ageFit * ageWeight;
    totalWeight += ageWeight;
    parts.push({
      criterion: 'age',
      weight: ageWeight,
      value: Number((ageFit * 100).toFixed(1)),
    });
  }

  if (hasGenderConstraint && candidate.gender) {
    const scores = candidate.gender_scores || {};
    let genderFit;
    if (typeof scores[role.preferred_gender] === 'number') {
      genderFit = Math.max(0, Math.min(1, scores[role.preferred_gender]));
    } else {
      genderFit = candidate.gender === role.preferred_gender ? 1.0 : 0.0;
    }

    const genderWeight = 0.1;
    weightedSum += genderFit * genderWeight;
    totalWeight += genderWeight;
    parts.push({
      criterion: 'gender',
      weight: genderWeight,
      value: Number((genderFit * 100).toFixed(1)),
    });
  }

  const score = totalWeight > 0 ? Number(((weightedSum / totalWeight) * 100).toFixed(1)) : 0;
  return { score, parts };
}

class CastingStore {
  constructor(dbPath = resolveDbPath()) {
    this.dbPath = dbPath;
    if (dbPath !== ':memory:') {
      fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    }
    this.db = new DatabaseSync(dbPath);
    this.db.exec('PRAGMA foreign_keys = ON;');
    this.initSchema();
    this.seedDefaultsIfEmpty();
  }

  initSchema() {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS casting_roles (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        target_emotion TEXT NOT NULL DEFAULT 'happy',
        age_min INTEGER,
        age_max INTEGER,
        preferred_gender TEXT,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS casting_candidates (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        role_id INTEGER NOT NULL REFERENCES casting_roles(id) ON DELETE CASCADE,
        name TEXT NOT NULL,
        filename TEXT NOT NULL DEFAULT '',
        detector TEXT NOT NULL DEFAULT 'yunet',
        age INTEGER,
        gender TEXT,
        dominant_emotion TEXT,
        emotion_json TEXT NOT NULL DEFAULT '{}',
        gender_scores_json TEXT NOT NULL DEFAULT '{}',
        face_confidence REAL,
        role_match_score REAL NOT NULL DEFAULT 0,
        notes TEXT NOT NULL DEFAULT '',
        thumbnail_data_url TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_candidates_role_score
        ON casting_candidates(role_id, role_match_score DESC);
    `);
  }

  seedDefaultsIfEmpty() {
    const countRow = this.db.prepare('SELECT COUNT(*) AS cnt FROM casting_roles').get();
    if (countRow.cnt > 0) return;

    this.createRole({
      title: 'Главная драматическая роль',
      description: 'Глубокая передача переживаний, грусть или драматическое напряжение',
      target_emotion: 'sad',
      age_min: 22,
      age_max: 42,
      preferred_gender: null,
    });

    this.createRole({
      title: 'Комедийный / рекламный кастинг',
      description: 'Искренняя улыбка, открытая позитивная мимика для коммерческих проектов',
      target_emotion: 'happy',
      age_min: 18,
      age_max: 35,
      preferred_gender: null,
    });
  }

  listRoles() {
    return this.db
      .prepare(
        `SELECT r.*, COUNT(c.id) AS candidates_count
         FROM casting_roles r
         LEFT JOIN casting_candidates c ON c.role_id = r.id
         GROUP BY r.id
         ORDER BY r.id ASC`
      )
      .all();
  }

  getRole(id) {
    return this.db.prepare('SELECT * FROM casting_roles WHERE id = ?').get(Number(id));
  }

  createRole({
    title,
    description = '',
    target_emotion = 'happy',
    age_min = null,
    age_max = null,
    preferred_gender = null,
  }) {
    const cleanTitle = String(title || '').trim();
    if (!cleanTitle) {
      throw new Error('Название роли обязательно');
    }
    const emo = String(target_emotion || 'happy').trim().toLowerCase();
    if (!SUPPORTED_EMOTIONS.includes(emo)) {
      throw new Error(`Неподдерживаемая эмоция '${emo}'`);
    }

    const minAge = age_min !== null && age_min !== '' ? Number(age_min) : null;
    const maxAge = age_max !== null && age_max !== '' ? Number(age_max) : null;
    if (minAge !== null && maxAge !== null && minAge > maxAge) {
      throw new Error('Минимальный возраст не может превышать максимальный');
    }

    const gender =
      preferred_gender === 'Woman' || preferred_gender === 'Man'
        ? preferred_gender
        : null;

    const now = new Date().toISOString();
    const info = this.db
      .prepare(
        `INSERT INTO casting_roles (title, description, target_emotion, age_min, age_max, preferred_gender, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        cleanTitle,
        String(description || '').trim(),
        emo,
        minAge,
        maxAge,
        gender,
        now
      );

    return this.getRole(info.lastInsertRowid);
  }

  deleteRole(id) {
    const roleCount = this.db.prepare('SELECT COUNT(*) AS cnt FROM casting_roles').get().cnt;
    if (roleCount <= 1) {
      throw new Error('Нельзя удалить последнюю роль кастинга');
    }
    const info = this.db.prepare('DELETE FROM casting_roles WHERE id = ?').run(Number(id));
    return info.changes > 0;
  }

  _hydrateCandidate(row, role) {
    if (!row) return null;
    const emotion = JSON.parse(row.emotion_json || '{}');
    const gender_scores = JSON.parse(row.gender_scores_json || '{}');
    const candidate = {
      id: row.id,
      role_id: row.role_id,
      name: row.name,
      filename: row.filename,
      detector: row.detector,
      age: row.age,
      gender: row.gender,
      dominant_emotion: row.dominant_emotion,
      emotion,
      gender_scores,
      face_confidence: row.face_confidence,
      role_match_score: row.role_match_score,
      notes: row.notes,
      thumbnail_data_url: row.thumbnail_data_url,
      created_at: row.created_at,
    };
    if (role) {
      candidate.match_breakdown = computeRoleMatchScore(candidate, role).parts;
    }
    return candidate;
  }

  listCandidates(roleId) {
    const role = this.getRole(roleId);
    if (!role) return [];
    const rows = this.db
      .prepare(
        `SELECT * FROM casting_candidates
         WHERE role_id = ?
         ORDER BY role_match_score DESC, id DESC`
      )
      .all(Number(roleId));
    return rows.map((row) => this._hydrateCandidate(row, role));
  }

  addCandidate(payload) {
    const role = this.getRole(payload.role_id);
    if (!role) {
      throw new Error('Указанная роль кастинга не найдена');
    }

    const name = String(payload.name || '').trim() || 'Кандидат';
    const emotion = payload.emotion || {};
    const genderScores = payload.gender_scores || {};
    const { score } = computeRoleMatchScore(
      {
        age: payload.age,
        gender: payload.gender,
        emotion,
        gender_scores: genderScores,
      },
      role
    );

    const thumb = String(payload.thumbnail_data_url || '');
    const safeThumb = thumb.startsWith('data:image/') && thumb.length < 150000 ? thumb : '';
    const now = new Date().toISOString();

    const info = this.db
      .prepare(
        `INSERT INTO casting_candidates (
          role_id, name, filename, detector, age, gender, dominant_emotion,
          emotion_json, gender_scores_json, face_confidence, role_match_score,
          notes, thumbnail_data_url, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        role.id,
        name,
        String(payload.filename || ''),
        String(payload.detector || 'yunet'),
        payload.age !== null && payload.age !== undefined ? Number(payload.age) : null,
        payload.gender ? String(payload.gender) : null,
        payload.dominant_emotion ? String(payload.dominant_emotion) : null,
        JSON.stringify(emotion),
        JSON.stringify(genderScores),
        payload.face_confidence !== null && payload.face_confidence !== undefined
          ? Number(payload.face_confidence)
          : null,
        score,
        String(payload.notes || '').trim(),
        safeThumb,
        now
      );

    const row = this.db
      .prepare('SELECT * FROM casting_candidates WHERE id = ?')
      .get(info.lastInsertRowid);
    return this._hydrateCandidate(row, role);
  }

  updateCandidateNotes(id, notes) {
    const info = this.db
      .prepare('UPDATE casting_candidates SET notes = ? WHERE id = ?')
      .run(String(notes || '').trim(), Number(id));
    if (info.changes === 0) return null;
    const row = this.db.prepare('SELECT * FROM casting_candidates WHERE id = ?').get(Number(id));
    const role = this.getRole(row.role_id);
    return this._hydrateCandidate(row, role);
  }

  deleteCandidate(id) {
    const info = this.db
      .prepare('DELETE FROM casting_candidates WHERE id = ?')
      .run(Number(id));
    return info.changes > 0;
  }

  close() {
    this.db.close();
  }
}

module.exports = {
  CastingStore,
  computeRoleMatchScore,
};
