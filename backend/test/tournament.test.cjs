const test = require('node:test');
const assert = require('node:assert/strict');
const { createTournamentService } = require('../services/tournamentService');
const { createTournamentController: tournamentController } = require('../controllers/tournamentController');
const { tournamentIdRequest, createTournamentRequest, updateTournamentRequest } = require('../requests/tournamentRequest');
function createTournamentController(service) {
    const controller = tournamentController(service);
    return {
        ...controller,
        createTournament: (req, res) => createTournamentRequest(req, res, () => controller.createTournament(req, res)),
        updateTournament: (req, res) => tournamentIdRequest(req, res, () => updateTournamentRequest(req, res, () => controller.updateTournament(req, res))),
        getTournament: (req, res) => tournamentIdRequest(req, res, () => controller.getTournament(req, res)),
        deleteTournament: (req, res) => tournamentIdRequest(req, res, () => controller.deleteTournament(req, res)),
    };
}

function response() {
    return { status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } };
}

test('creation binds the verified owner and trims the tournament name', async () => {
    const service = createTournamentService({ query: async (sql, params) => {
        assert.match(sql, /INSERT INTO tournaments/);
        assert.deepEqual(params, ['Cup', 'knockout', 7]);
        return { rows: [{ id: 1, owner_id: 7 }] };
    } });
    const controller = createTournamentController(service);
    const res = response();
    await controller.createTournament({ user: { id: 7 }, body: { name: ' Cup ', type: 'knockout' } }, res);
    assert.equal(res.code, 201);
    assert.equal(res.body.data.owner_id, 7);
});

test('invalid fields and IDs never reach the service', async () => {
    const controller = createTournamentController(new Proxy({}, { get() { assert.fail('Service called'); } }));
    for (const body of [{ name: 'Cup', type: 'league', owner_id: 99 },
        { name: '', type: 'league' }, { name: 'Cup', type: 'other' }]) {
        const res = response();
        await controller.createTournament({ user: { id: 7 }, body }, res);
        assert.equal(res.code, 400);
    }
    for (const body of [{}, { status: null }, { status: 'invalid' }]) {
        const res = response();
        await controller.updateTournament({ user: { id: 7 }, params: { tournamentId: '1' }, body }, res);
        assert.equal(res.code, 400);
    }
    const res = response();
    await controller.getTournament({ user: { id: 7 }, params: { tournamentId: '2147483648' } }, res);
    assert.equal(res.code, 400);
});

test('updates and deletes constrain mutations to the acting owner', async () => {
    const service = createTournamentService({ query: async (sql, params) => {
        assert.match(sql, /WHERE id = \$1 AND owner_id = \$2/);
        assert.deepEqual(params.slice(0, 2), [3, 7]);
        return { rows: [] };
    } });
    assert.equal(await service.updateTournament(3, 7, { status: 'active' }), null);
    assert.equal(await service.deleteTournament(3, 7), null);
});

test('dependent records prevent deletion with a conflict response', async () => {
    const service = createTournamentService({ query: async () => { throw { code: '23503' }; } });
    const res = response();
    await createTournamentController(service).deleteTournament({ user: { id: 7 }, params: { tournamentId: '3' } }, res);
    assert.equal(res.code, 409);
});

test('list and detail restrict visibility to owners and members', async () => {
    const service = createTournamentService({ query: async (sql) => {
        assert.match(sql, /owner_id = \$/);
        assert.match(sql, /EXISTS/);
        assert.match(sql, /m.user_id = \$/);
        return { rows: [] };
    } });
    assert.deepEqual(await service.listTournaments(7), []);
    assert.equal(await service.getTournament(3, 7), null);
});
