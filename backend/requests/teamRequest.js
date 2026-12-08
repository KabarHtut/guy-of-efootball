function teamIdRequest(req, res, next) {
    const id = String(req.params?.teamId);
    if (!/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(Number(id)) || Number(id) > 2147483647) {
        return res.status(400).json({ success: false, message: 'Invalid team ID.' });
    }
    return next();
}

function validate(body, partial) {
    if (!body || typeof body !== 'object' || Array.isArray(body)) return 'Team data is required.';
    if (Object.keys(body).some((key) => !['name', 'logo'].includes(key))) return 'Unknown team field.';
    if (partial && !Object.keys(body).length) return 'Provide at least one field to update.';
    if ((!partial || body.name !== undefined) &&
        (typeof body.name !== 'string' || !body.name.trim() || body.name.trim().length > 150)) {
        return 'Name must be between 1 and 150 characters.';
    }
    if (body.logo !== undefined && body.logo !== null && typeof body.logo !== 'string') {
        return 'Logo must be a string or null.';
    }
    return null;
}

function bodyRequest(partial) {
    return (req, res, next) => {
        const message = validate(req.body, partial);
        if (message) return res.status(400).json({ success: false, message });
        return next();
    };
}

module.exports = { teamIdRequest, createTeamRequest: bodyRequest(false), updateTeamRequest: bodyRequest(true) };
