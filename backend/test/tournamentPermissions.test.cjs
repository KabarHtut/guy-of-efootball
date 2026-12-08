const test = require('node:test');
const assert = require('node:assert/strict');
const { hasTournamentPermission } = require('../authorization/tournamentPermissions');
const requirePermission = require('../middleware/requireTournamentPermission');

test('role permissions keep owner/admin operations separate from editing', () => {
    const ownerOnly = ['tournament.update', 'tournament.delete', 'ownership.transfer', 'admin.manage'];
    for (const action of ownerOnly) {
        assert.equal(hasTournamentPermission('owner', action), true);
        assert.equal(hasTournamentPermission('admin', action), false);
        assert.equal(hasTournamentPermission('editor', action), false);
    }
    assert.equal(hasTournamentPermission('admin', 'editor.manage'), true);
    assert.equal(hasTournamentPermission('owner', 'editor.manage'), true);
    assert.equal(hasTournamentPermission('editor', 'editor.manage'), false);
    for (const action of ['team.manage', 'match.manage', 'result.manage']) {
        for (const role of ['owner', 'admin', 'editor']) {
            assert.equal(hasTournamentPermission(role, action), true);
        }
        assert.equal(hasTournamentPermission(null, action), false);
    }
    assert.equal(hasTournamentPermission('owner', 'unknown'), false);
    assert.equal(hasTournamentPermission('owner', 'toString'), false);
});

async function invoke({ user = { id: 7 }, id = '12', rows = [], error, action = 'team.manage' } = {}) {
    const calls = [];
    const db = { query: async (...args) => {
        calls.push(args);
        if (error) throw error;
        return { rows };
    } };
    const req = { user, params: { tournamentId: id } };
    const res = { status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } };
    const nextCalls = [];
    await requirePermission(action, db)(req, res, (...args) => nextCalls.push(args));
    return { req, res, calls, nextCalls };
}

test('unauthenticated requests never query the database', async () => {
    const result = await invoke({ user: null });
    assert.equal(result.res.code, 401);
    assert.equal(result.calls.length, 0);
});

test('invalid tournament IDs never reach the database', async () => {
    for (const id of ['0', '-1', '12abc', '1 OR 1=1', '2147483648', '']) {
        const result = await invoke({ id });
        assert.equal(result.res.code, 400);
        assert.equal(result.calls.length, 0);
    }
});

test('missing tournament and nonmember requests are denied', async () => {
    assert.equal((await invoke()).res.code, 404);
    assert.equal((await invoke({ rows: [{ id: 12, role: null }] })).res.code, 403);
    assert.equal((await invoke({ rows: [{ id: 12, role: 'admin' }], action: 'admin.manage' })).res.code, 403);
});

test('editor can manage results using server-loaded membership and bound IDs', async () => {
    const result = await invoke({ rows: [{ id: 12, role: 'editor' }], action: 'result.manage' });
    assert.deepEqual(result.calls[0][1], [12, 7]);
    assert.deepEqual(result.req.tournament, { id: 12, role: 'editor' });
    assert.deepEqual(result.nextCalls, [[]]);
});

test('database errors go to Express error handling', async () => {
    const error = new Error('database unavailable');
    const result = await invoke({ error });
    assert.deepEqual(result.nextCalls, [[error]]);
});

test('unknown actions fail when middleware is configured', () => {
    assert.throws(() => requirePermission('invalid'), TypeError);
});
