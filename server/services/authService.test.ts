import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import {
  AuthService,
  hashPin,
  isValidPin,
  PIN_LOCKOUT_MAX_ATTEMPTS,
  verifyPin,
} from './authService.ts';
import { DataService } from './dataService.ts';

function createTempServices() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'itask-auth-test-'));
  process.env.DATA_DIR = dir;
  const dataService = new DataService(dir);
  const authService = new AuthService(dataService);
  return {
    dir,
    dataService,
    authService,
    cleanup() {
      delete process.env.DATA_DIR;
      fs.rmSync(dir, { recursive: true, force: true });
    },
  };
}

test('isValidPin accepts only 6 numerical digits', () => {
  assert.equal(isValidPin('123456'), true);
  assert.equal(isValidPin('000001'), true);
  assert.equal(isValidPin('12345'), false);
  assert.equal(isValidPin('1234567'), false);
  assert.equal(isValidPin('12345a'), false);
  assert.equal(isValidPin(''), false);
  assert.equal(isValidPin(123456), false);
});

test('hashPin & verifyPin store salted hash and never plaintext', () => {
  const { salt, hash } = hashPin('482910');
  assert.notEqual(hash, '482910');
  assert.equal(hash.includes('482910'), false);
  assert.equal(verifyPin('482910', salt, hash), true);
  assert.equal(verifyPin('482911', salt, hash), false);
});

test('AuthService identifies employees by unique PIN and prevents duplicate PINs', () => {
  const { dataService, authService, cleanup } = createTempServices();
  try {
    const adminCred = hashPin('739104');
    const empCred = hashPin('264815');
    const now = new Date().toISOString();

    dataService.createEmployee({
      id: 'emp_admin',
      name: 'Rajesh Patel',
      role: 'Admin',
      active: true,
      pinSalt: adminCred.salt,
      pinHash: adminCred.hash,
      createdAt: now,
      updatedAt: now,
    });

    dataService.createEmployee({
      id: 'emp_riya',
      name: 'Riya Sharma',
      role: 'Employee',
      active: true,
      pinSalt: empCred.salt,
      pinHash: empCred.hash,
      createdAt: now,
      updatedAt: now,
    });

    assert.equal(authService.findEmployeeByPin('739104')?.id, 'emp_admin');
    assert.equal(authService.findEmployeeByPin('264815')?.id, 'emp_riya');
    assert.equal(authService.findEmployeeByPin('999999'), null);

    // Duplicate detection
    assert.equal(authService.isPinInUse('739104'), true);
    assert.equal(authService.isPinInUse('739104', 'emp_admin'), false);
    assert.equal(authService.isPinInUse('739104', 'emp_riya'), true);
    assert.equal(authService.isPinInUse('555444'), false);
  } finally {
    cleanup();
  }
});

test('AuthService temporarily locks login after 5 unsuccessful attempts', () => {
  const { authService, cleanup } = createTempServices();
  try {
    const ip = '192.168.1.50';
    for (let i = 1; i < PIN_LOCKOUT_MAX_ATTEMPTS; i += 1) {
      const res = authService.recordFailure(ip);
      assert.equal(res.locked, false);
      assert.equal(res.remainingAttempts, PIN_LOCKOUT_MAX_ATTEMPTS - i);
    }

    const fifth = authService.recordFailure(ip);
    assert.equal(fifth.locked, true);
    assert.equal(fifth.remainingAttempts, 0);
    assert.equal(authService.getLockoutStatus(ip).locked, true);

    authService.clearFailures(ip);
    assert.equal(authService.getLockoutStatus(ip).locked, false);
  } finally {
    cleanup();
  }
});

test('Persisted sessions survive restart and are revoked immediately on deactivation', () => {
  const { dir, dataService, authService, cleanup } = createTempServices();
  try {
    const cred = hashPin('618293');
    const now = new Date().toISOString();
    dataService.createEmployee({
      id: 'emp_1',
      name: 'Amit Verma',
      role: 'Employee',
      active: true,
      pinSalt: cred.salt,
      pinHash: cred.hash,
      createdAt: now,
      updatedAt: now,
    });

    const session = authService.createSession('emp_1', 'Employee');

    // Simulate server restart by constructing fresh DataService & AuthService against same DATA_DIR
    const restartedData = new DataService(dir);
    const restartedAuth = new AuthService(restartedData);

    const req = {
      headers: { cookie: `itask_session=${session.token}` },
      method: 'GET',
    } as never;

    const resolved = restartedAuth.resolveAuthenticatedUser(req);
    assert.equal(resolved?.user.id, 'emp_1');

    // Deactivate employee and revoke sessions
    restartedData.updateEmployee('emp_1', { active: false });
    restartedAuth.revokeAllForUser('emp_1');

    const afterDeactivation = restartedAuth.resolveAuthenticatedUser(req);
    assert.equal(afterDeactivation, null);
  } finally {
    cleanup();
  }
});
