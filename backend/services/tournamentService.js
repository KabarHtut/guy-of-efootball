const pool = require('../config/db');

function createTournamentService(db = pool) {
    async function createTournament({ name, type }, ownerId) {
        const { rows } = await db.query(
            `INSERT INTO tournaments (name, type, owner_id)
             VALUES ($1, $2, $3) RETURNING *`,
            [name.trim(), type, ownerId]
        );
        return rows[0];
    }

    async function listTournaments(userId) {
        const { rows } = await db.query(
            `SELECT t.* FROM tournaments t
             WHERE t.owner_id = $1 OR EXISTS (
                 SELECT 1 FROM tournament_members m
                 WHERE m.tournament_id = t.id AND m.user_id = $1
             ) ORDER BY t.created_at DESC, t.id DESC`, [userId]
        );
        return rows;
    }

    async function getTournament(id, userId) {
        const { rows } = await db.query(
            `SELECT t.* FROM tournaments t WHERE t.id = $1 AND (
                t.owner_id = $2 OR EXISTS (
                    SELECT 1 FROM tournament_members m
                    WHERE m.tournament_id = t.id AND m.user_id = $2
                )
             )`, [id, userId]
        );
        return rows[0] || null;
    }

    async function updateTournament(id, ownerId, { name, type, status }) {
        const { rows } = await db.query(
            `UPDATE tournaments SET name = COALESCE($3, name),
                type = COALESCE($4, type), status = COALESCE($5, status),
                updated_at = CURRENT_TIMESTAMP
             WHERE id = $1 AND owner_id = $2 RETURNING *`,
            [id, ownerId, name === undefined ? null : name.trim(), type ?? null, status ?? null]
        );
        return rows[0] || null;
    }

    async function deleteTournament(id, ownerId) {
        try {
            const { rows } = await db.query(
                'DELETE FROM tournaments WHERE id = $1 AND owner_id = $2 RETURNING id',
                [id, ownerId]
            );
            return rows[0] || null;
        } catch (error) {
            if (error.code === '23503') {
                const conflict = new Error('Remove tournament teams, matches, and standings before deleting.');
                conflict.code = 'TOURNAMENT_HAS_DEPENDENCIES';
                throw conflict;
            }
            throw error;
        }
    }

    return { createTournament, listTournaments, getTournament, updateTournament, deleteTournament };
}

module.exports = { ...createTournamentService(), createTournamentService };
