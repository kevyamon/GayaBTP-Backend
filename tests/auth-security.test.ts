import './setupEnv';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import { Request, Response } from 'express';
import { generateAccessToken, verifyAccessToken } from '../src/utils/token.util';
import { authenticate, authorize } from '../src/middlewares/auth.middleware';
import { sanitizeInputs } from '../src/middlewares/security.middleware';
import { env } from '../src/config/env.config';
import { AppError } from '../src/utils/appError';

describe('Sécurité Auth, JWT & RBAC', () => {
  it('signe et vérifie correctement un Access Token valide', () => {
    const token = generateAccessToken({
      userId: '507f1f77bcf86cd799439011',
      role: 'professionnel',
      email: 'pro@gayabtp.ci',
    });
    const decoded = verifyAccessToken(token);
    assert.equal(decoded.userId, '507f1f77bcf86cd799439011');
    assert.equal(decoded.role, 'professionnel');
    assert.equal(decoded.email, 'pro@gayabtp.ci');
  });

  it('rejette un jeton expiré avec AppError 401', () => {
    const expired = jwt.sign(
      { userId: '123', role: 'particulier', email: 'a@b.ci' },
      env.JWT_ACCESS_SECRET,
      { expiresIn: -10 }
    );
    assert.throws(
      () => verifyAccessToken(expired),
      (err: unknown) => err instanceof AppError && err.statusCode === 401
    );
  });

  it('rejette une requête sans Bearer token dans authenticate', () => {
    const req = { headers: {} } as Request;
    let capturedErr: unknown;
    authenticate(req, {} as Response, (err?: unknown) => {
      capturedErr = err;
    });
    assert.ok(capturedErr instanceof AppError);
    assert.equal(capturedErr.statusCode, 401);
  });

  it('bloque un particulier sur une route admin (RBAC)', () => {
    const req = {
      user: { userId: 'u1', role: 'particulier', email: 'client@gayabtp.ci' },
    } as Request;
    let capturedErr: unknown;
    authorize('admin')(req, {} as Response, (err?: unknown) => {
      capturedErr = err;
    });
    assert.ok(capturedErr instanceof AppError);
    assert.equal(capturedErr.statusCode, 403);
  });

  it('autorise un administrateur sur une route admin', () => {
    const req = {
      user: { userId: 'a1', role: 'admin', email: 'admin@gayabtp.ci' },
    } as Request;
    let capturedErr: unknown;
    authorize('admin')(req, {} as Response, (err?: unknown) => {
      capturedErr = err;
    });
    assert.equal(capturedErr, undefined);
  });

  it('supprime les clés NoSQL dangereuses ($ et .) dans sanitizeInputs', () => {
    const req = {
      body: {
        email: 'user@gayabtp.ci',
        $where: 'malicious()',
        nested: { $gt: '', 'user.role': 'admin', safeField: 'ok' },
      },
      query: { $ne: '1', city: 'Abidjan' },
      params: {},
    } as unknown as Request;

    sanitizeInputs(req, {} as Response, () => {});
    assert.equal('$where' in req.body, false);
    assert.equal('$gt' in req.body.nested, false);
    assert.equal('user.role' in req.body.nested, false);
    assert.equal(req.body.nested.safeField, 'ok');
    assert.equal('$ne' in req.query, false);
    assert.equal(req.query.city, 'Abidjan');
  });
});
