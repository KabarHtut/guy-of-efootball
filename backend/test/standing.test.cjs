const test = require('node:test');
const assert = require('node:assert/strict');
const { DatabaseSync } = require('node:sqlite');
const { createStandingService } = require('../services/standingService');
const { createStandingController } = require('../controllers/standingController');
const { standingTeamIdRequest } = require('../requests/standingRequest');

function response() {
    return { status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } };
}

// Execute the actual service SQL on disposable data. PostgreSQL driver and
// connection behavior still require PostgreSQL integration testing.
function fixture(t) {
    const db = new DatabaseSync(':memory:');
    t.after(() => db.close());
    db.exec(`
        CREATE TABLE tournaments (id INTEGER PRIMARY KEY, type TEXT);
        CREATE TABLE teams (id INTEGER PRIMARY KEY, tournament_id INTEGER, name TEXT, logo TEXT);
        CREATE TABLE matches (id INTEGER PRIMARY KEY, tournament_id INTEGER, home_team_id INTEGER,
            away_team_id INTEGER, home_score INTEGER, away_score INTEGER, status TEXT, winner_id INTEGER);
        INSERT INTO tournaments VALUES (3, 'league'), (8, 'league'), (9, 'knockout');
        INSERT INTO teams VALUES (10, 3, 'A', NULL), (11, 3, 'B', NULL), (12, 3, 'C', NULL),
            (13, 3, 'D', NULL), (80, 8, 'Foreign', NULL), (90, 9, 'Knockout', NULL);
    `);
    const service = createStandingService({ query: async (sql, params) => {
        const bindings = Object.fromEntries(params.map((value, i) => [`$${i + 1}`, value]));
        return { rows: db.prepare(sql).all(bindings).map((row) => ({ ...row })) };
    } });
    return { db, service };
}

test('teams appear automatically with zero totals and no standing records', async (t) => {
    const { service } = fixture(t);
    const rows = await service.listStandings(3);
    assert.deepEqual(rows.map((row) => row.team_id), [10, 11, 12, 13]);
    for (const row of rows) {
        for (const field of ['played', 'won', 'drawn', 'lost', 'goals_for', 'goals_against', 'goal_difference', 'points']) {
            assert.equal(row[field], 0);
        }
    }
});

test('completed scores calculate both sides and draws without needing winner_id', async (t) => {
    const { db, service } = fixture(t);
    db.exec(`INSERT INTO matches VALUES
        (1, 3, 10, 11, 2, 1, 'completed', NULL),
        (2, 3, 11, 12, 0, 0, 'completed', NULL),
        (3, 3, 12, 10, 3, 1, 'completed', NULL)`);
    assert.deepEqual(await service.getStanding(10, 3), {
        tournament_id: 3, team_id: 10, team_name: 'A', team_logo: null,
        played: 2, won: 1, drawn: 0, lost: 1, goals_for: 3, goals_against: 4, goal_difference: -1, points: 3
    });
    const b = await service.getStanding(11, 3);
    assert.equal(b.played, 2);
    assert.equal(b.drawn, 1);
    assert.equal(b.points, 1);
    assert.equal((await service.getStanding(12, 3)).points, 4);
    assert.deepEqual((await service.listStandings(3)).map((row) => row.team_id), [12, 10, 11, 13]);
});

test('corrections, repeated reads, reopened matches and deletions never accumulate stale points', async (t) => {
    const { db, service } = fixture(t);
    db.exec("INSERT INTO matches VALUES (1, 3, 10, 11, 2, 1, 'completed', NULL)");
    assert.equal((await service.getStanding(10, 3)).points, 3);
    assert.equal((await service.getStanding(10, 3)).points, 3);
    db.exec('UPDATE matches SET home_score = 0, away_score = 1 WHERE id = 1');
    assert.equal((await service.getStanding(10, 3)).points, 0);
    assert.equal((await service.getStanding(11, 3)).points, 3);
    db.exec("UPDATE matches SET status = 'live' WHERE id = 1");
    assert.equal((await service.getStanding(11, 3)).played, 0);
    db.exec("UPDATE matches SET status = 'completed' WHERE id = 1");
    assert.equal((await service.getStanding(11, 3)).points, 3);
    db.exec('DELETE FROM matches WHERE id = 1');
    assert.equal((await service.getStanding(11, 3)).points, 0);
});

test('incomplete, live, scheduled and cross-tournament matches do not contribute', async (t) => {
    const { db, service } = fixture(t);
    db.exec(`INSERT INTO matches VALUES
        (1, 3, 10, 11, 2, 1, 'live', NULL),
        (2, 3, 10, 11, 2, 1, 'scheduled', NULL),
        (3, 3, 10, 11, NULL, 1, 'completed', NULL),
        (4, 3, 10, 80, 2, 1, 'completed', NULL),
        (5, 8, 10, 11, 2, 1, 'completed', NULL),
        (6, 3, 10, NULL, 2, 1, 'completed', NULL)`);
    for (const row of await service.listStandings(3)) assert.equal(row.played, 0);
    assert.deepEqual(await service.listStandings(9), []);
    assert.equal(await service.getStanding(80, 3), null);
});

test('ranking breaks ties by goal difference, goals scored, then stable team ID', async (t) => {
    const { db, service } = fixture(t);
    db.exec(`INSERT INTO matches VALUES
        (1, 3, 10, 13, 1, 0, 'completed', NULL),
        (2, 3, 11, 13, 3, 1, 'completed', NULL),
        (3, 3, 12, 13, 4, 2, 'completed', NULL)`);
    assert.deepEqual((await service.listStandings(3)).map((row) => row.team_id), [12, 11, 10, 13]);
});

test('outsiders, unauthenticated users and knockout tournaments cannot access standings', async () => {
    const service = new Proxy({}, { get() { assert.fail('Standing service reached'); } });
    for (const [tournament, expected] of [[{ type: 'knockout' }, 400], [null, 404]]) {
        const controller = createStandingController(service, { getTournament: async () => tournament });
        for (const action of ['listStandings', 'getStanding']) {
            const res = response();
            await controller[action]({ user: { id: 7 }, params: { tournamentId: '3', teamId: '10' } }, res);
            assert.equal(res.code, expected);
        }
    }
    const res = response();
    await createStandingController(service).listStandings({ params: {} }, res);
    assert.equal(res.code, 401);
});

test('standing team IDs are validated and manual mutation routes and methods are absent', () => {
    for (const teamId of ['0', '-1', 'abc', '2147483648']) {
        const res = response();
        standingTeamIdRequest({ params: { teamId } }, res, () => assert.fail('Invalid team ID accepted'));
        assert.equal(res.code, 400);
    }
    assert.deepEqual(Object.keys(createStandingService({})).sort(), ['getStanding', 'listStandings']);
    const routes = require('../routes/standing').stack.filter((layer) => layer.route).map((layer) => layer.route);
    assert.equal(routes.length, 2);
    assert.ok(routes.every((route) => Object.keys(route.methods).join() === 'get'));
});
