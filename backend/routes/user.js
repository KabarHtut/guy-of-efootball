const express = require('express');
const { register } = require('../controllers/userController');
const { login, me, logout } = require('../controllers/authController');
const authenticate = require('../middleware/authenticate');

const { registerRequest, loginRequest } = require('../requests/authRequest');

const router = express.Router();

router.post('/register', registerRequest, register);
router.post('/login', loginRequest, login);
router.get('/me', authenticate, me);
router.post('/logout', authenticate, logout);

module.exports = router;
