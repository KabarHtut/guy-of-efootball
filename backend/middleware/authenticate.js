const authService = require('../services/authService');

function createAuthenticate(service = authService) {
    return async function authenticate(req, res, next) {
        res.set('Cache-Control', 'no-store');
        const authorization = req.headers.authorization;
        const match = typeof authorization === 'string' && /^Bearer ([a-f0-9]{64})$/i.exec(authorization);
        // Always derive identity from the session, even if previous middleware set it.
        delete req.user;
        delete req.authToken;
        if (!match) {
            return res.status(401).json({ success: false, message: 'Authentication required.' });
        }
        try {
            const user = await service.authenticate(match[1]);
            if (!user) {
                return res.status(401).json({ success: false, message: 'Invalid or expired token.' });
            }
            req.user = user;
            req.authToken = match[1];
            return next();
        } catch (error) {
            console.error('Authentication failed:', error);
            return res.status(500).json({ success: false, message: 'Unable to authenticate.' });
        }
    };
}

module.exports = createAuthenticate();
module.exports.createAuthenticate = createAuthenticate;
