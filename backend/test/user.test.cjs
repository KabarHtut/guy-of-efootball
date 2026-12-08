const test = require('node:test');
const assert = require('node:assert/strict');
const { scryptSync, createHash } = require('node:crypto');
const { createAuthService, hashPassword } = require('../services/authService');
const { createRegister: registerController } = require('../controllers/userController');
const { registerRequest } = require('../requests/authRequest');
const createRegister = service => (req, res) => registerRequest(req, res, () => registerController(service)(req, res));

async function invoke(body, error) {
    const calls = [];
    const user = {
        id: 1, name: 'Player', email: 'player@example.com',
        created_at: '2026-11-25T00:00:00Z', updated_at: '2026-11-25T00:00:00Z',
    };
    let released = false;
    const client = { query: async (...args) => {
        calls.push(args);
        if (args[0].includes('INSERT INTO users')) {
            if (error) throw error;
            return { rows: [user] };
        }
        if (args[0].includes('INSERT INTO user_sessions')) return { rows: [{ expires_at: '2030-01-01' }] };
        return { rows: [] };
    }, release() { released = true; } };
    const db = { connect: async () => client };
    const res = { headers: {}, set(key, value) { this.headers[key] = value; return this; }, status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } };
    const service = createAuthService(db, undefined, async () => 'secure-hash');
    await createRegister(service)({ body }, res);
    return { calls, res, user, released };
}

const valid = { name: ' Player ', email: ' PLAYER@example.com ', password: 'password123' };

test('registration commits user and hashed session, returning a usable token and public user', async () => {
    const { calls, res, user, released } = await invoke(valid);
    assert.equal(res.code, 201);
    assert.equal(res.body.success, true);
    assert.deepEqual(res.body.data.user, user);
    assert.equal(res.body.data.token_type, 'Bearer');
    assert.equal(res.body.data.expires_at, '2030-01-01');
    assert.match(res.body.data.token, /^[a-f0-9]{64}$/);
    assert.equal(res.headers['Cache-Control'], 'no-store');
    assert.equal(calls[0][0], 'BEGIN');
    assert.deepEqual(calls[1][1], ['Player', 'player@example.com', 'secure-hash']);
    assert.doesNotMatch(calls[1][0].split('RETURNING')[1], /password/);
    const tokenHash = createHash('sha256').update(res.body.data.token).digest('hex');
    assert.deepEqual(calls[2][1], [user.id, tokenHash, 604800]);
    assert.equal(calls[3][0], 'COMMIT');
    assert.equal(released, true);
    const auth = createAuthService({ query: async (sql, params) => {
        assert.equal(params[0], tokenHash);
        return { rows: [user] };
    } });
    assert.deepEqual(await auth.authenticate(res.body.data.token), user);
});

test('invalid registration input never queries the database', async () => {
    for (const body of [undefined, {}, { ...valid, name: ' ' },
        { ...valid, name: 'a'.repeat(151) }, { ...valid, email: 'invalid' },
        { ...valid, password: 'short' }, { ...valid, password: 'a'.repeat(1025) },
        { ...valid, password: 12345678 }]) {
        const { res, calls } = await invoke(body);
        assert.equal(res.code, 400);
        assert.equal(calls.length, 0);
    }
});

test('duplicate email returns conflict', async () => {
    const { res, calls, released } = await invoke(valid, { code: '23505', constraint: 'users_email_unique_idx' });
    assert.equal(res.code, 409);
    assert.equal(calls[2][0], 'ROLLBACK');
    assert.equal(calls.length, 3);
    assert.equal(released, true);
});

test('session creation failure rolls registration back and releases the connection', async () => {
    const calls = [];
    const error = new Error('Session storage unavailable');
    let released = false;
    const client = {
        async query(sql) {
            calls.push(sql);
            if (sql.includes('INSERT INTO users')) return { rows: [{ id: 1 }] };
            if (sql.includes('INSERT INTO user_sessions')) throw error;
            return { rows: [] };
        },
        release() { released = true; },
    };
    const service = createAuthService({ connect: async () => client }, undefined, async () => 'secure-hash');
    await assert.rejects(service.registerUser(valid), (caught) => caught === error);
    assert.equal(calls[0], 'BEGIN');
    assert.equal(calls.at(-1), 'ROLLBACK');
    assert.equal(calls.includes('COMMIT'), false);
    assert.equal(released, true);
});

test('password hashes are salted and verifiable with stored parameters', async () => {
    const first = await hashPassword(valid.password);
    const second = await hashPassword(valid.password);
    assert.notEqual(first, second);
    const [algorithm, N, r, p, salt, digest] = first.split('$');
    assert.equal(algorithm, 'scrypt');
    const derived = scryptSync(valid.password, salt, 64, {
        N: Number(N), r: Number(r), p: Number(p), maxmem: 64 * 1024 * 1024,
    });
    assert.equal(derived.toString('hex'), digest);
    assert.ok(!first.includes(valid.password));
});
