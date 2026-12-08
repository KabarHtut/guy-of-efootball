function standingTeamIdRequest(req, res, next) {
    const id = String(req.params?.teamId);
    if (!/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(Number(id)) || Number(id) > 2147483647) {
        return res.status(400).json({ success: false, message: 'Invalid team ID.' });
    }
    return next();
}

module.exports = { standingTeamIdRequest };
