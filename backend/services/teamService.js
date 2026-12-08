const pool = require('../config/db');

function createTeamService(db = pool) {
    async function createTeam(tournamentId, { name, logo }) {
        const { rows } = await db.query(
            `INSERT INTO teams (tournament_id, name, logo)
             VALUES ($1, $2, $3) RETURNING *`,
            [tournamentId, name.trim(), logo ?? null]
        );
        return rows[0];
    }

    async function listTeams(tournamentId) {
        const { rows } = await db.query(
            'SELECT * FROM teams WHERE tournament_id = $1 ORDER BY id DESC',
            [tournamentId]
        );
        return rows;
    }

    async function getTeam(id, tournamentId) {
        const { rows } = await db.query(
            'SELECT * FROM teams WHERE id = $1 AND tournament_id = $2',
            [id, tournamentId]
        );
        return rows[0] || null;
    }

    async function updateTeam(id, tournamentId, { name, logo }) {
        const { rows } = await db.query(
            `UPDATE teams SET name = COALESCE($3, name),
                logo = CASE WHEN $4::boolean THEN $5::text ELSE logo END
             WHERE id = $1 AND tournament_id = $2 RETURNING *`,
            [id, tournamentId, name === undefined ? null : name.trim(), logo !== undefined, logo ?? null]
        );
        return rows[0] || null;
    }

    async function deleteTeam(id, tournamentId) {
        try {
            const { rows } = await db.query(
                'DELETE FROM teams WHERE id = $1 AND tournament_id = $2 RETURNING id',
                [id, tournamentId]
            );
            return rows[0] || null;
        } catch (error) {
            if (error.code === '23503') {
                const conflict = new Error('Remove team matches and standings before deleting.');
                conflict.code = 'TEAM_HAS_DEPENDENCIES';
                throw conflict;
            }
            throw error;
        }
    }

    return { createTeam, listTeams, getTeam, updateTeam, deleteTeam };
}

module.exports = { ...createTeamService(), createTeamService };
