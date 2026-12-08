const authService = require('../services/authService');

function createAuthController(service = authService) {
    async function login(req, res) {
        const { email, password } = req.body || {};
        res.set('Cache-Control', 'no-store');
        try {
            const data = await service.login({ email, password });
            if (!data) {
                return res.status(401).json({ success: false, message: 'Invalid email or password.' });
            }
            return res.status(200).json({ success: true, data });
        } catch (error) {
            console.error('Login failed:', error);
            return res.status(500).json({ success: false, message: 'Unable to log in.' });
        }
    }

    function me(req, res) {
        return res.status(200).json({ success: true, data: req.user });
    }

    async function logout(req, res) {
        try {
            await service.logout(req.authToken);
            return res.status(200).json({ success: true, message: 'Logged out successfully.' });
        } catch (error) {
            console.error('Logout failed:', error);
            return res.status(500).json({ success: false, message: 'Unable to log out.' });
        }
    }

    return { login, me, logout };
}

module.exports = { ...createAuthController(), createAuthController };
