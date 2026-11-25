const test = require('node:test');
const assert = require('node:assert/strict');

const { CastingStore, computeRoleMatchScore } = require('../src/castingStore');

test('computeRoleMatchScore computes deterministic transparent score', () => {
  const role = {
    target_emotion: 'happy',
    age_min: 20,
    age_max: 30,
    preferred_gender: 'Woman',
  };

  const perfect = computeRoleMatchScore(
    {
      age: 25,
      gender: 'Woman',
      gender_scores: { Woman: 1.0, Man: 0.0 },
      emotion: { happy: 1.0 },
    },
    role
  );
  assert.equal(perfect.score, 100);
  assert.equal(perfect.parts.length, 3);

  const partial = computeRoleMatchScore(
    {
      age: 45, // 15 years over max -> 0 age fit
      gender: 'Man',
      gender_scores: { Woman: 0.0, Man: 1.0 },
      emotion: { happy: 0.5 },
    },
    role
  );
  // 0.5 * 0.7 = 0.35 out of 1.0 => 35%
  assert.equal(partial.score, 35);
});

test('CastingStore manages roles, candidates, notes, and cascading deletes', () => {
  const store = new CastingStore(':memory:');
  try {
    const seeded = store.listRoles();
    assert.equal(seeded.length, 2);

    const createdRole = store.createRole({
      title: 'Антагонист',
      description: 'Выраженная злость/напряжение',
      target_emotion: 'angry',
      age_min: 30,
      age_max: 50,
      preferred_gender: 'Man',
    });
    assert.equal(createdRole.target_emotion, 'angry');

    const c1 = store.addCandidate({
      role_id: createdRole.id,
      name: 'Актёр 1',
      filename: 'a1.jpg',
      detector: 'yunet',
      age: 35,
      gender: 'Man',
      dominant_emotion: 'angry',
      emotion: { angry: 0.9, neutral: 0.1 },
      gender_scores: { Man: 0.98, Woman: 0.02 },
      face_confidence: 0.95,
    });
    assert.ok(c1.role_match_score > 90);

    const c2 = store.addCandidate({
      role_id: createdRole.id,
      name: 'Актёр 2',
      filename: 'a2.jpg',
      detector: 'yunet',
      age: 35,
      gender: 'Man',
      dominant_emotion: 'happy',
      emotion: { happy: 0.9, angry: 0.05 },
      gender_scores: { Man: 0.99, Woman: 0.01 },
      face_confidence: 0.94,
    });

    const list = store.listCandidates(createdRole.id);
    assert.equal(list.length, 2);
    assert.equal(list[0].id, c1.id);
    assert.equal(list[1].id, c2.id);

    const updated = store.updateCandidateNotes(c1.id, 'Отличный дубль');
    assert.equal(updated.notes, 'Отличный дубль');

    assert.equal(store.deleteCandidate(c2.id), true);
    assert.equal(store.listCandidates(createdRole.id).length, 1);

    assert.equal(store.deleteRole(createdRole.id), true);
    assert.equal(store.listRoles().length, 2);
  } finally {
    store.close();
  }
});
