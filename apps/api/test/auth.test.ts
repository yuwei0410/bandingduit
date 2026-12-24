import { UnsecuredJWT } from 'jose';
import { expect, test, vi } from 'vitest';
import { readAdminConfig, readViewer } from '../src/auth';
import { admin, demoSession, ownerSession, sessionFor, strangerSession } from './session';

const nobody = { role: 'NONE', login: null };

test('the owner, the demo and a stranger get their roles', async () => {
  expect(await readViewer(await ownerSession(), admin)).toEqual({ role: 'OWNER', login: 'yuwei0410' });
  expect(await readViewer(await demoSession(), admin)).toEqual({ role: 'DEMO', login: 'demo' });
  expect(await readViewer(await strangerSession(), admin))
    .toEqual({ role: 'NONE', login: 'someone-else' });
});

test.each<[string, () => string | null | Promise<string>]>([
  ['expired', () => sessionFor('149868963', 'yuwei0410', { expires: '-1m' })],
  ['no expiry', () => sessionFor('149868963', 'yuwei0410', { expires: null })],
  ['wrong secret', () => sessionFor('149868963', 'yuwei0410', { secret: 'x'.repeat(40) })],
  ['wrong audience', () => sessionFor('149868963', 'yuwei0410', { audience: 'other' })],
  ['unsigned', () => `Bearer ${new UnsecuredJWT({ login: 'yuwei0410' }).setSubject('149868963')
    .setIssuer('bandingduit-web').setAudience('bandingduit-api').setExpirationTime('8h').encode()}`],
  ['junk', () => 'Bearer junk'],
  ['nothing', () => null],
])('%s is nobody', async (_name, session) => {
  expect(await readViewer(await session(), admin)).toEqual(nobody);
});

test('without settings nobody gets in, even with a well-signed session', async () => {
  expect(await readViewer(await ownerSession(), undefined)).toEqual(nobody);
});

test('settings are read, and an unsafe secret switches admin off without printing it', () => {
  const log = vi.spyOn(console, 'warn').mockImplementation(() => {});
  const secret = 's'.repeat(32);
  expect(readAdminConfig({ SESSION_SECRET: secret, ADMIN_GITHUB_IDS: ' 1, 22 ,' }))
    .toEqual({ sessionSecret: secret, ownerIds: ['1', '22'] });
  expect(log).not.toHaveBeenCalled();

  expect(readAdminConfig({ SESSION_SECRET: 'too-short', ADMIN_GITHUB_IDS: '1' })).toBeUndefined();
  expect(readAdminConfig({})).toBeUndefined();
  expect(log).toHaveBeenCalledTimes(2);
  expect(JSON.stringify(log.mock.calls)).not.toContain('too-short');
  log.mockRestore();
});

test('an owner ID can never be the demo account', () => {
  const config = readAdminConfig({ SESSION_SECRET: 's'.repeat(32), ADMIN_GITHUB_IDS: 'demo,7' });
  expect(config?.ownerIds).toEqual(['7']);
});
