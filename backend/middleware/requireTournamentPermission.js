const pool = require('../config/db');
const {
    hasTournamentPermission,
    isTournamentAction,
} = require('../authorization/tournamentPermissions');

// Authentication must populate req.user from a verified session/token first.
// Never populate req.user from a request body, query parameter, or user ID header.
function requireTournamentPermission(action, db = pool) {
    if (!isTournamentAction(action)) {
        throw new TypeError(`Unknown tournament permission: ${action}`);
    }

    return async (req, res, next) => {
        if (!Number.isSafeInteger(req.user?.id) || req.user.id <= 0) {
            return res.status(401).json({ message: 'Authentication required' });
        }

        // Routes using this middleware must name their parameter :tournamentId.
        const rawId = req.params.tournamentId;
        if (!/^[1-9]\d*$/.test(String(rawId))) {
            return res.status(400).json({ message: 'Invalid tournament ID' });
        }
        const tournamentId = Number(rawId);
        if (!Number.isSafeInteger(tournamentId) || tournamentId > 2147483647) {
            return res.status(400).json({ message: 'Invalid tournament ID' });
        }

        try {
            const { rows } = await db.query(
                `SELECT t.id,
                        CASE WHEN t.owner_id = $2 THEN 'owner' ELSE m.role END AS role
                 FROM tournaments t
                 LEFT JOIN tournament_members m
                   ON m.tournament_id = t.id AND m.user_id = $2
                 WHERE t.id = $1`,
                [tournamentId, req.user.id]
            );

            if (rows.length === 0) {
                return res.status(404).json({ message: 'Tournament not found' });
            }
            if (!hasTournamentPermission(rows[0].role, action)) {
                return res.status(403).json({ message: 'Permission denied' });
            }

            req.tournament = { id: rows[0].id, role: rows[0].role };
            return next();
        } catch (error) {
            return next(error);
        }
    };
}

module.exports = requireTournamentPermission;
