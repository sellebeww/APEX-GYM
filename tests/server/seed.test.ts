import { expect, it } from 'vitest';
import { setup } from './helpers.ts';

it('demo accounts only use the reserved .test domain, never real addresses', () => {
  const emails = (setup().db.prepare('SELECT email FROM users').all() as { email: string }[]).map(u => u.email);
  expect(emails.length).toBeGreaterThan(5);
  expect(emails.filter(e => !e.endsWith('@gym.test'))).toEqual([]);
});
