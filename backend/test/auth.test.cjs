const test = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { hashPassword } = require('../services/authService');
const { createAuthService, verifyPassword } = require('../services/authService');
const { createAuthController: authController } = require('../controllers/authController');
const { loginRequest } = require('../requests/authRequest');
function createAuthController(service) {
    const controller = authController(service);
    return { ...controller, login: (req, res) => loginRequest(req, res, () => controller.login(req, res)) };
}
const { createAuthenticate } = require('../middleware/authenticate');

function response() {
    return {
        headers: {},
        set(key, value) { this.headers[key] = value; return this; },
        status(code) { this.code = code; return this; },
        json(body) { this.body = body; return this; },
    };
}

test('password verification accepts correct passwords and rejects wrong or malformed hashes', async () => {
    const hash = await hashPassword('my-password');
    assert.equal(await verifyPassword('my-password', hash), true);
    assert.equal(await verifyPassword('wrong-password', hash), false);
    for (const malformed of [undefined, 'plaintext', hash.replace('32768', '99999999'), `${hash}$extra`]) {
        assert.equal(await verifyPassword('my-password', malformed), false);
    }
});

test('login stores only a token hash; authentication and logout use that hash', async () => {
    const calls = [];
    const user = { id: 7, name: 'Player', email: 'player@example.com', password_hash: 'stored-hash' };
    let sessionHash;
    let expired = false;
    const expires = new Date('2030-01-01');
    const db = { query: async (sql, params) => {
        calls.push({ sql, params });
        if (sql.includes('FROM users WHERE')) return { rows: [user] };
        if (sql.includes('INSERT INTO user_sessions')) {
            sessionHash = params[1];
            return { rows: [{ expires_at: expires }] };
        }
        if (sql.includes('DELETE FROM user_sessions')) {
            assert.equal(params[0], sessionHash);
            sessionHash = null;
            return { rows: [] };
        }
        assert.match(sql, /s.expires_at > CURRENT_TIMESTAMP/);
        return { rows: params[0] === sessionHash && !expired ? [{ id: user.id, name: user.name, email: user.email }] : [] };
    } };
    const service = createAuthService(db, async (password, hash) => password === 'correct' && hash === 'stored-hash');
    const login = await service.login({ email: ' PLAYER@example.com ', password: 'correct' });
    assert.deepEqual(calls[0].params, ['player@example.com']);
    assert.match(login.token, /^[a-f0-9]{64}$/);
    assert.equal(login.token_type, 'Bearer');
    assert.equal(login.expires_at, expires);
    assert.equal(login.user.password_hash, undefined);
    assert.equal(sessionHash, createHash('sha256').update(login.token).digest('hex'));
    assert.notEqual(sessionHash, login.token);
    assert.equal(calls[1].params[2], 604800);
    assert.equal((await service.authenticate(login.token)).id, 7);
    expired = true;
    assert.equal(await service.authenticate(login.token), null);
    expired = false;
    assert.equal(await service.authenticate('a'.repeat(64)), null);
    await service.logout(login.token);
    assert.equal(await service.authenticate(login.token), null);
    const count = calls.length;
    assert.equal(await service.authenticate('malformed'), null);
    assert.equal(calls.length, count);
});

test('unknown emails and wrong passwords do password work and never create sessions', async () => {
    for (const rows of [[], [{ id: 1, password_hash: 'stored-hash' }]]) {
        let queries = 0;
        let checks = 0;
        const service = createAuthService({ query: async () => { queries++; return { rows }; } },
            async () => { checks++; return false; });
        assert.equal(await service.login({ email: 'user@example.com', password: 'wrong' }), null);
        assert.equal(queries, 1);
        assert.equal(checks, 1);
    }
});

test('login controller validates input and returns generic credential errors', async () => {
    let calls = 0;
    const controller = createAuthController({ login: async () => { calls++; return null; } });
    for (const body of [undefined, {}, { email: 'invalid', password: 'password' },
        { email: 'user@example.com', password: '' }, { email: 'user@example.com', password: 'a'.repeat(1025) }]) {
        const res = response();
        await controller.login({ body }, res);
        assert.equal(res.code, 400);
    }
    assert.equal(calls, 0);
    const res = response();
    await controller.login({ body: { email: 'user@example.com', password: 'wrong' } }, res);
    assert.equal(res.code, 401);
    assert.equal(res.body.message, 'Invalid email or password.');
});

test('login response is not cached and logout revokes the authenticated token', async () => {
    const data = { token: 'a'.repeat(64), user: { id: 7 } };
    let revoked;
    const controller = createAuthController({
        login: async () => data,
        logout: async (token) => { revoked = token; },
    });
    const res = response();
    await controller.login({ body: { email: 'user@example.com', password: 'password' } }, res);
    assert.equal(res.code, 200);
    assert.deepEqual(res.body.data, data);
    assert.equal(res.headers['Cache-Control'], 'no-store');
    const me = response();
    controller.me({ user: data.user }, me);
    assert.deepEqual(me.body.data, data.user);
    const logout = response();
    await controller.logout({ authToken: data.token }, logout);
    assert.equal(revoked, data.token);
    assert.equal(logout.code, 200);
});

test('authentication rejects missing, malformed, invalid, expired, or revoked tokens', async () => {
    let calls = 0;
    const authenticate = createAuthenticate({ authenticate: async () => { calls++; return null; } });
    for (const authorization of [undefined, 'Basic abc', 'Bearer junk', `Bearer ${'a'.repeat(64)}`]) {
        const req = { headers: { authorization }, user: { id: 999 } };
        const res = response();
        await authenticate(req, res, () => assert.fail('unauthenticated request continued'));
        assert.equal(res.code, 401);
        assert.equal(req.user, undefined);
    }
    assert.equal(calls, 1);
});

test('authentication sets verified identity for permission middleware', async () => {
    const user = { id: 7, name: 'Player' };
    const token = 'b'.repeat(64);
    const authenticate = createAuthenticate({ authenticate: async (received) => {
        assert.equal(received, token);
        return user;
    } });
    const req = { headers: { authorization: `Bearer ${token}` }, body: { user_id: 999 } };
    let nextCalls = 0;
    await authenticate(req, response(), () => { nextCalls++; });
    assert.deepEqual(req.user, user);
    assert.equal(req.authToken, token);
    assert.equal(nextCalls, 1);
});
