function validId(value) {
    return Number.isInteger(value) && value > 0 && value <= 2147483647;
}

function matchIdRequest(req, res, next) {
    const id = String(req.params?.matchId);
    if (!/^[1-9]\d*$/.test(id) || !validId(Number(id))) {
        return res.status(400).json({ success: false, message: 'Invalid match ID.' });
    }
    return next();
}

function validate(body, partial) {
    if (!body || typeof body !== 'object' || Array.isArray(body)) return 'Match data is required.';
    const allowed = ['round', 'home_team_id', 'away_team_id', 'home_score', 'away_score', 'winner_id', 'status', 'next_match_id'];
    if (Object.keys(body).some((key) => !allowed.includes(key))) return 'Unknown match field.';
    if (partial && !Object.keys(body).length) return 'Provide at least one field to update.';
    if (body.round !== undefined && body.round !== null &&
        !['ROUND_16', 'QUARTER_FINAL', 'SEMI_FINAL', 'FINAL'].includes(body.round)) return 'Invalid match round.';
    if (body.status !== undefined && !['scheduled', 'live', 'completed'].includes(body.status)) return 'Invalid match status.';
    for (const field of ['home_team_id', 'away_team_id', 'winner_id', 'next_match_id']) {
        if (body[field] !== undefined && body[field] !== null && !validId(body[field])) return `${field} must be a positive integer or null.`;
    }
    for (const field of ['home_score', 'away_score']) {
        if (body[field] !== undefined && body[field] !== null &&
            (!Number.isInteger(body[field]) || body[field] < 0 || body[field] > 2147483647)) {
            return `${field} must be a non-negative integer or null.`;
        }
    }
    if (body.home_team_id != null && body.home_team_id === body.away_team_id) return 'Home and away teams must be different.';
    return null;
}

function bodyRequest(partial) {
    return (req, res, next) => {
        const message = validate(req.body, partial);
        if (message) return res.status(400).json({ success: false, message });
        return next();
    };
}

module.exports = { matchIdRequest, createMatchRequest: bodyRequest(false), updateMatchRequest: bodyRequest(true) };
