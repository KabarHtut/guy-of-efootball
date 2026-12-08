const pool = require('../config/db');

// Only these fixed column names may be interpolated into SQL; values stay bound.
const fields = ['round', 'home_team_id', 'away_team_id', 'home_score', 'away_score', 'winner_id', 'status', 'next_match_id'];
const types = ['varchar', 'integer', 'integer', 'integer', 'integer', 'integer', 'varchar', 'integer'];
const validReferences = `
    (c.home_team_id IS NULL OR EXISTS (SELECT 1 FROM teams t WHERE t.id = c.home_team_id AND t.tournament_id = c.tournament_id))
    AND (c.away_team_id IS NULL OR EXISTS (SELECT 1 FROM teams t WHERE t.id = c.away_team_id AND t.tournament_id = c.tournament_id))
    AND (c.winner_id IS NULL OR EXISTS (SELECT 1 FROM teams t WHERE t.id = c.winner_id AND t.tournament_id = c.tournament_id))
    AND (c.next_match_id IS NULL OR EXISTS (SELECT 1 FROM matches n WHERE n.id = c.next_match_id AND n.tournament_id = c.tournament_id))`;

function invalidMatch(message = 'Teams and next match must belong to this tournament.') {
    const error = new Error(message);
    error.code = 'INVALID_MATCH';
    return error;
}

function createMatchService(db = pool) {
    async function write(query, params) {
        try {
            return await db.query(query, params);
        } catch (error) {
            if (error.code === '23514' || error.code === '23503') {
                throw invalidMatch('Invalid match: check team IDs, winner, scores, and next match.');
            }
            throw error;
        }
    }

    async function createMatch(tournamentId, data) {
        const columns = fields.join(', ');
        const values = fields.map((field, i) => `$${i + 2}::${types[i]} AS ${field}`).join(', ');
        const { rows } = await write(
            `WITH candidate AS (SELECT $1::integer AS tournament_id, ${values})
             INSERT INTO matches (tournament_id, ${columns})
             SELECT c.tournament_id, ${fields.map((field) => `c.${field}`).join(', ')}
             FROM candidate c WHERE ${validReferences} RETURNING *`,
            [tournamentId, ...fields.map((field) => data[field] ?? (field === 'status' ? 'scheduled' : null))]
        );
        if (!rows.length) throw invalidMatch();
        return rows[0];
    }

    async function listMatches(tournamentId) {
        const { rows } = await db.query('SELECT * FROM matches WHERE tournament_id = $1 ORDER BY id ASC', [tournamentId]);
        return rows;
    }

    async function getMatch(id, tournamentId) {
        const { rows } = await db.query('SELECT * FROM matches WHERE id = $1 AND tournament_id = $2', [id, tournamentId]);
        return rows[0] || null;
    }

    async function updateMatch(id, tournamentId, data) {
        const params = [id, tournamentId];
        const values = fields.map((field, i) => {
            if (data[field] === undefined) return `m.${field}`;
            params.push(data[field]);
            return `$${params.length}::${types[i]} AS ${field}`;
        }).join(', ');
        const { rows } = await write(
            `WITH candidate AS (
                SELECT m.id, m.tournament_id, ${values}
                FROM matches m WHERE m.id = $1 AND m.tournament_id = $2
             ) UPDATE matches m SET ${fields.map((field) => `${field} = c.${field}`).join(', ')}
             FROM candidate c WHERE m.id = c.id AND m.tournament_id = $2 AND ${validReferences}
             RETURNING m.*`, params
        );
        if (!rows.length && await getMatch(id, tournamentId)) throw invalidMatch();
        return rows[0] || null;
    }

    async function deleteMatch(id, tournamentId) {
        try {
            const { rows } = await db.query('DELETE FROM matches WHERE id = $1 AND tournament_id = $2 RETURNING id', [id, tournamentId]);
            return rows[0] || null;
        } catch (error) {
            if (error.code === '23503') {
                const conflict = new Error('Remove next-match links to this match before deleting.');
                conflict.code = 'MATCH_HAS_DEPENDENCIES';
                throw conflict;
            }
            throw error;
        }
    }

    return { createMatch, listMatches, getMatch, updateMatch, deleteMatch };
}

module.exports = { ...createMatchService(), createMatchService };
