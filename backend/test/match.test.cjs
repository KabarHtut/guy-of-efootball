const test = require('node:test');
const assert = require('node:assert/strict');
const { createMatchService } = require('../services/matchService');
const { createMatchController } = require('../controllers/matchController');
const { createMatchRequest, updateMatchRequest, matchIdRequest } = require('../requests/matchRequest');

function response() {
    return { status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } };
}

test('invalid match fields, scores, statuses, and IDs never reach handlers', () => {
    const next = () => assert.fail('Invalid request reached handler');
    for (const body of [null, [], { tournament_id: 99 }, { home_score: -1 }, { away_score: 1.5 },
        { home_score: 2147483648 }, { home_team_id: '1' }, { winner_id: 0 }, { round: 'OTHER' },
        { status: null }, { status: 'finished' }, { home_team_id: 1, away_team_id: 1 }]) {
        const res = response();
        createMatchRequest({ body }, res, next);
        assert.equal(res.code, 400);
    }
    const res = response();
    updateMatchRequest({ body: {} }, res, next);
    assert.equal(res.code, 400);
    for (const matchId of ['0', '-1', 'abc', '2147483648']) {
        const res = response();
        matchIdRequest({ params: { matchId } }, res, next);
        assert.equal(res.code, 400);
    }
});

test('match requests accept zero scores and nullable bracket fields', () => {
    let calls = 0;
    for (const body of [{ home_score: 0, away_score: 0, status: 'live' },
        { home_team_id: null, away_team_id: null, winner_id: null, next_match_id: null, round: null }]) {
        updateMatchRequest({ body }, response(), () => calls++);
    }
    assert.equal(calls, 2);
});

test('creation defaults to scheduled and checks all references within the tournament', async () => {
    const service = createMatchService({ query: async (sql, params) => {
        assert.match(sql, /INSERT INTO matches/);
        for (const field of ['home_team_id', 'away_team_id', 'winner_id', 'next_match_id']) {
            assert.match(sql, new RegExp(`\\.id = c\\.${field} AND \\w\\.tournament_id = c\\.tournament_id`));
        }
        assert.deepEqual(params, [3, 'FINAL', 10, 11, null, null, null, 'scheduled', null]);
        return { rows: [{ id: 5, tournament_id: 3, status: 'scheduled' }] };
    } });
    assert.equal((await service.createMatch(3, { round: 'FINAL', home_team_id: 10, away_team_id: 11 })).status, 'scheduled');
});

test('partial update preserves omitted fields and binds explicit null and zero', async () => {
    const service = createMatchService({ query: async (sql, params) => {
        assert.match(sql, /m.id = \$1 AND m.tournament_id = \$2/);
        assert.match(sql, /m.home_team_id/);
        assert.match(sql, /\$3::integer AS home_score/);
        assert.match(sql, /\$4::integer AS winner_id/);
        assert.deepEqual(params, [5, 3, 0, null]);
        return { rows: [{ id: 5, home_score: 0, winner_id: null }] };
    } });
    assert.equal((await service.updateMatch(5, 3, { home_score: 0, winner_id: null })).home_score, 0);
});

test('foreign tournament references return a client error and missing match returns null', async () => {
    const service = createMatchService({ query: async () => ({ rows: [] }) });
    await assert.rejects(service.createMatch(3, { home_team_id: 99 }), { code: 'INVALID_MATCH' });
    assert.equal(await service.updateMatch(5, 3, { home_team_id: 99 }), null);
    const existing = createMatchService({ query: async (sql) => ({ rows: sql.startsWith('SELECT') ? [{ id: 5 }] : [] }) });
    await assert.rejects(existing.updateMatch(5, 3, { next_match_id: 99 }), { code: 'INVALID_MATCH' });
});

test('database constraints become client errors and referenced-match deletion becomes a conflict', async () => {
    for (const code of ['23514', '23503']) {
        const service = createMatchService({ query: async () => { throw { code }; } });
        const controller = createMatchController(service);
        const res = response();
        await controller.updateMatch({ user: { id: 7 }, params: { tournamentId: '3', matchId: '5' }, body: { winner_id: 99 } }, res);
        assert.equal(res.code, 400);
    }
    const service = createMatchService({ query: async () => { throw { code: '23503' }; } });
    const res = response();
    await createMatchController(service).deleteMatch({ user: { id: 7 }, params: { tournamentId: '3', matchId: '5' } }, res);
    assert.equal(res.code, 409);
});

test('unauthenticated users and outsiders cannot read match lists or details', async () => {
    const service = new Proxy({}, { get() { assert.fail('Unauthorized service access'); } });
    const controller = createMatchController(service, { getTournament: async () => null });
    for (const action of ['listMatches', 'getMatch']) {
        for (const user of [undefined, { id: 9 }]) {
            const res = response();
            await controller[action]({ user, params: { tournamentId: '3', matchId: '5' } }, res);
            assert.equal(res.code, user ? 404 : 401);
        }
    }
});

test('detail and deletion constrain match IDs to their tournament', async () => {
    const service = createMatchService({ query: async (sql, params) => {
        assert.match(sql, /WHERE id = \$1 AND tournament_id = \$2/);
        assert.deepEqual(params, [5, 3]);
        return { rows: [] };
    } });
    assert.equal(await service.getMatch(5, 3), null);
    assert.equal(await service.deleteMatch(5, 3), null);
});
