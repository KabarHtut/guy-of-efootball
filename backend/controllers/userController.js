const authService = require('../services/authService');

function createRegister(service = authService) {
    return async function register(req, res) {
        const { name, email, password } = req.body || {};

        try {
            const data = await service.registerUser({ name, email, password });
            res.set('Cache-Control', 'no-store');
            return res.status(201).json({ success: true, data });
        } catch (error) {
            if (error.code === 'EMAIL_ALREADY_REGISTERED') {
                return res.status(409).json({ success: false, message: 'Email is already registered.' });
            }
            console.error('User registration failed:', error);
            return res.status(500).json({ success: false, message: 'Unable to register user.' });
        }
    };
}

module.exports = { register: createRegister(), createRegister };
