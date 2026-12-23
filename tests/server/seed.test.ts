import { expect, it } from 'vitest';
import { migrate, openDatabase } from '../../server/db/index.ts';
import { seedCatalog, seedLibrary } from '../../server/db/seed.ts';
import { setup } from './helpers.ts';

it('demo accounts only use the reserved .test domain, never real addresses', () => {
  const emails = (setup().db.prepare('SELECT email FROM users').all() as { email: string }[]).map(u => u.email);
  expect(emails.length).toBeGreaterThan(5);
  expect(emails.filter(e => !e.endsWith('@gym.test'))).toEqual([]);
});

it('fills an empty catalog without any demo accounts, and never touches an existing one', () => {
  const db = openDatabase(':memory:');
  migrate(db);
  const count = (table: string) => (db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number }).n;
  expect(seedCatalog(db)).toBe(true);
  expect(count('membership_plans')).toBeGreaterThan(0);
  expect(count('pt_packages')).toBeGreaterThan(0);
  seedLibrary(db);
  const library = [count('exercises'), count('food_items')];
  expect(Math.min(...library)).toBeGreaterThan(0);
  seedLibrary(db);
  expect([count('exercises'), count('food_items')]).toEqual(library);
  expect(count('users')).toBe(0);
  db.prepare("UPDATE membership_plans SET price = 400000 WHERE id = 'plan-1m'").run();
  expect(seedCatalog(db)).toBe(false);
  expect(db.prepare("SELECT price FROM membership_plans WHERE id = 'plan-1m'").get()).toEqual({ price: 400000 });
});
