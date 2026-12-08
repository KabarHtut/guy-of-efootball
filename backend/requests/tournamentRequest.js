function validId(value) {
    return /^[1-9]\d*$/.test(String(value)) && Number.isSafeInteger(Number(value)) && Number(value) <= 2147483647;
}

function validate(body, partial = false) {
    if (!body || typeof body !== 'object' || Array.isArray(body)) return 'Tournament data is required.';
    const allowed = partial ? ['name', 'type', 'status'] : ['name', 'type'];
    if (Object.keys(body).some((key) => !allowed.includes(key))) return 'Unknown tournament field.';
    if (partial && !Object.keys(body).length) return 'Provide at least one field to update.';
    if ((!partial || body.name !== undefined) &&
        (typeof body.name !== 'string' || !body.name.trim() || body.name.trim().length > 150)) {
        return 'Name must be between 1 and 150 characters.';
    }
    if ((!partial || body.type !== undefined) && !['league', 'knockout'].includes(body.type)) {
        return 'Type must be league or knockout.';
    }
    if (body.status !== undefined && !['draft', 'active', 'completed'].includes(body.status)) {
        return 'Status must be draft, active, or completed.';
    }
    return null;
}

function tournamentIdRequest(req, res, next) {
    if (!validId(req.params?.tournamentId)) {
        return res.status(400).json({ success: false, message: 'Invalid tournament ID.' });
    }
    return next();
}

function bodyRequest(partial) {
    return (req, res, next) => {
        const message = validate(req.body, partial);
        if (message) return res.status(400).json({ success: false, message });
        return next();
    };
}

module.exports = {
    tournamentIdRequest,
    createTournamentRequest: bodyRequest(false),
    updateTournamentRequest: bodyRequest(true),
};
