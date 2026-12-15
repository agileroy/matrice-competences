import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDemoStore, DEMO_STORAGE_KEY, TRIAL_STORAGE_KEY } from '../site/js/demo-store.js';
import { TRIAL_TEAM_ID, DEMO_TEAM_ID } from '../site/js/demo-core.js';

const memory = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), m }; };
const once = (subscribe) => new Promise((resolve) => { const stop = subscribe((v) => { stop?.(); resolve(v); }); });

test("l'équipe d'essai part vide, se remplit, et reste séparée de la démo", async () => {
  const storage = memory();
  const trial = createDemoStore({ storage, events: null, trial: true });
  assert.equal(trial.isTrial, true);
  assert.equal((await trial.getTeam(TRIAL_TEAM_ID)).name, 'Mon équipe d’essai');
  const empty = await once((cb) => trial.onTeamData(TRIAL_TEAM_ID, cb));
  assert.equal(Object.keys(empty.members ?? {}).length, 0);
  const data = trial.teamData(TRIAL_TEAM_ID);
  const m = await data.addMember({ name: 'Léa', order: 1 });
  const s = await data.addSkill({ label: 'SQL', refTarget: 3, backupTarget: 2, order: 1 });
  await data.setRating(m, s, 2, true);
  assert.ok(storage.m.has(TRIAL_STORAGE_KEY));
  assert.ok(!storage.m.has(DEMO_STORAGE_KEY));
  // rechargement : l'essai est retrouvé ; la démo garde son équipe fictive
  const again = createDemoStore({ storage, events: null, trial: true });
  const filled = await once((cb) => again.onTeamData(TRIAL_TEAM_ID, cb));
  assert.equal(filled.levels[m][s], 2);
  const demo = createDemoStore({ storage, events: null });
  assert.equal((await demo.getTeam(DEMO_TEAM_ID)).name, 'Équipe démo');
  await again.resetDemo();
  const reset = await once((cb) => again.onTeamData(TRIAL_TEAM_ID, cb));
  assert.equal(Object.keys(reset.members ?? {}).length, 0);
});
