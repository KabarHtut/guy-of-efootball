const pool = require('../config/db');

// Calculate on every read so corrections, deletions and reopened matches cannot
// leave stale totals or count the same result more than once.
const standingsQuery = `
    WITH completed_matches AS (
        SELECT m.* FROM matches m
        JOIN tournaments tr ON tr.id = m.tournament_id AND tr.type = 'league'
        JOIN teams h ON h.id = m.home_team_id AND h.tournament_id = m.tournament_id
        JOIN teams a ON a.id = m.away_team_id AND a.tournament_id = m.tournament_id
        WHERE m.tournament_id = $1 AND m.status = 'completed'
          AND m.home_score IS NOT NULL AND m.away_score IS NOT NULL
          AND m.home_team_id <> m.away_team_id
    ), results AS (
        SELECT home_team_id AS team_id, home_score AS goals_for, away_score AS goals_against
        FROM completed_matches
        UNION ALL
        SELECT away_team_id AS team_id, away_score AS goals_for, home_score AS goals_against
        FROM completed_matches
    ), totals AS (
        SELECT t.tournament_id, t.id AS team_id, t.name AS team_name, t.logo AS team_logo,
               CAST(COUNT(r.team_id) AS INTEGER) AS played,
               CAST(SUM(CASE WHEN r.goals_for > r.goals_against THEN 1 ELSE 0 END) AS INTEGER) AS won,
               CAST(SUM(CASE WHEN r.goals_for = r.goals_against THEN 1 ELSE 0 END) AS INTEGER) AS drawn,
               CAST(SUM(CASE WHEN r.goals_for < r.goals_against THEN 1 ELSE 0 END) AS INTEGER) AS lost,
               CAST(COALESCE(SUM(r.goals_for), 0) AS INTEGER) AS goals_for,
               CAST(COALESCE(SUM(r.goals_against), 0) AS INTEGER) AS goals_against
        FROM teams t
        JOIN tournaments tr ON tr.id = t.tournament_id AND tr.type = 'league'
        LEFT JOIN results r ON r.team_id = t.id
        WHERE t.tournament_id = $1
        GROUP BY t.tournament_id, t.id, t.name, t.logo
    )
    SELECT *, goals_for - goals_against AS goal_difference, won * 3 + drawn AS points
    FROM totals`;

function createStandingService(db = pool) {
    async function listStandings(tournamentId) {
        const { rows } = await db.query(
            `${standingsQuery}
             ORDER BY points DESC, goal_difference DESC, goals_for DESC, team_id ASC`,
            [tournamentId]
        );
        return rows;
    }

    async function getStanding(teamId, tournamentId) {
        const { rows } = await db.query(`${standingsQuery} WHERE team_id = $2`, [tournamentId, teamId]);
        return rows[0] || null;
    }

    return { listStandings, getStanding };
}

module.exports = { ...createStandingService(), createStandingService };
