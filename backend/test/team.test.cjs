const test = require('node:test');
const assert = require('node:assert/strict');
const { createTeamService } = require('../services/teamService');
const { createTeamController } = require('../controllers/teamController');
const { createTeamRequest, updateTeamRequest, teamIdRequest } = require('../requests/teamRequest');

function response() {
    return { status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } };
}

test('team detail, update, and delete are scoped to the parent tournament', async () => {
    const service = createTeamService({ query: async (sql, params) => {
        assert.match(sql, /WHERE id = \$1 AND tournament_id = \$2/);
        assert.deepEqual(params.slice(0, 2), [10, 3]);
        return { rows: [] };
    } });
    assert.equal(await service.getTeam(10, 3), null);
    assert.equal(await service.updateTeam(10, 3, { name: 'Team' }), null);
    assert.equal(await service.deleteTeam(10, 3), null);
});

test('logo omission preserves it while explicit null removes it', async () => {
    const parameters = [];
    const service = createTeamService({ query: async (sql, params) => {
        parameters.push(params);
        return { rows: [{ id: 10 }] };
    } });
    await service.updateTeam(10, 3, { name: ' Team ' });
    await service.updateTeam(10, 3, { logo: null });
    assert.deepEqual(parameters, [[10, 3, 'Team', false, null], [10, 3, null, true, null]]);
});

test('invalid team bodies and IDs stop before handlers', () => {
    const next = () => assert.fail('Invalid request reached handler');
    for (const body of [{}, { name: ' ' }, { name: 'Team', tournament_id: 99 }, { name: 'Team', logo: 12 }]) {
        const res = response();
        createTeamRequest({ body }, res, next);
        assert.equal(res.code, 400);
    }
    for (const body of [{}, { name: null }, { owner_id: 1 }]) {
        const res = response();
        updateTeamRequest({ body }, res, next);
        assert.equal(res.code, 400);
    }
    for (const teamId of ['0', '-1', '2147483648', 'abc']) {
        const res = response();
        teamIdRequest({ params: { teamId } }, res, next);
        assert.equal(res.code, 400);
    }
});

test('outsiders cannot read teams through list or detail', async () => {
    const service = new Proxy({}, { get() { assert.fail('Unauthorized service access'); } });
    const controller = createTeamController(service, { getTournament: async () => null });
    for (const action of ['listTeams', 'getTeam']) {
        const res = response();
        await controller[action]({ user: { id: 9 }, params: { tournamentId: '3', teamId: '10' } }, res);
        assert.equal(res.code, 404);
    }
});

test('dependent matches or standings produce a conflict when deleting a team', async () => {
    const service = createTeamService({ query: async () => { throw { code: '23503' }; } });
    const controller = createTeamController(service);
    const res = response();
    await controller.deleteTeam({ user: { id: 7 }, params: { tournamentId: '3', teamId: '10' } }, res);
    assert.equal(res.code, 409);
});
