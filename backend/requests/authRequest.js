function registerRequest(req, res, next) {
    const { name, email, password } = req.body || {};
    if (typeof name !== 'string' || !name.trim() || name.trim().length > 150) {
        return res.status(400).json({ success: false, message: 'Name must be between 1 and 150 characters.' });
    }
    if (typeof email !== 'string' || email.trim().length > 254 ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
        return res.status(400).json({ success: false, message: 'A valid email address is required.' });
    }
    if (typeof password !== 'string' || password.length < 8 || Buffer.byteLength(password, 'utf8') > 1024) {
        return res.status(400).json({ success: false, message: 'Password must contain at least 8 characters and at most 1024 bytes.' });
    }

    return next();
}

function loginRequest(req, res, next) {
    const { email, password } = req.body || {};
    if (typeof email !== 'string' || email.trim().length > 254 ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
        typeof password !== 'string' || !password.length || Buffer.byteLength(password, 'utf8') > 1024) {
        return res.status(400).json({ success: false, message: 'Valid email and password are required.' });
    }
    return next();
}

module.exports = { registerRequest, loginRequest };
