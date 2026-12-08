const { createHash, randomBytes, scrypt: scryptCallback, timingSafeEqual } = require('node:crypto');
const { promisify } = require('node:util');
const pool = require('../config/db');

const scrypt = promisify(scryptCallback);
const SESSION_SECONDS = 7 * 24 * 60 * 60;
// Perform the same password work for unknown accounts without creating a session.
const DUMMY_HASH = `scrypt$32768$8$3$${'0'.repeat(32)}$${'0'.repeat(128)}`;

async function hashPassword(password) {
    const salt = randomBytes(16).toString('hex');
    const hash = await scrypt(password, salt, 64, {
        N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024,
    });
    return `scrypt$32768$8$3$${salt}$${hash.toString('hex')}`;
}

async function verifyPassword(password, storedHash) {
    if (typeof storedHash !== 'string') return false;
    const parts = storedHash.split('$');
    if (parts.length !== 6) return false;
    const [algorithm, N, r, p, salt, digest] = parts;
    if (algorithm !== 'scrypt' || N !== '32768' || r !== '8' || p !== '3' ||
        !/^[a-f0-9]{32}$/.test(salt) || !/^[a-f0-9]{128}$/.test(digest)) return false;
    const derived = await scrypt(password, salt, 64, {
        N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024,
    });
    return timingSafeEqual(derived, Buffer.from(digest, 'hex'));
}

function hashToken(token) {
    return createHash('sha256').update(token).digest('hex');
}

async function createSession(user, db = pool) {
    const token = randomBytes(32).toString('hex');
    const session = await db.query(
        `INSERT INTO user_sessions (user_id, token_hash, expires_at)
         VALUES ($1, $2, CURRENT_TIMESTAMP + $3 * INTERVAL '1 second')
         RETURNING expires_at`,
        [user.id, hashToken(token), SESSION_SECONDS]
    );
    return {
        token,
        token_type: 'Bearer',
        expires_at: session.rows[0].expires_at,
        user: {
            id: user.id, name: user.name, email: user.email,
            created_at: user.created_at, updated_at: user.updated_at,
        },
    };
}

function createAuthService(db = pool, verify = verifyPassword, hash = hashPassword) {
    async function registerUser({ name, email, password }) {
        const passwordHash = await hash(password);
        const client = await db.connect();
        try {
            await client.query('BEGIN');
            const { rows } = await client.query(
                `INSERT INTO users (name, email, password_hash)
                 VALUES ($1, $2, $3)
                 RETURNING id, name, email, created_at, updated_at`,
                [name.trim(), email.trim().toLowerCase(), passwordHash]
            );
            const session = await createSession(rows[0], client);
            await client.query('COMMIT');
            return session;
        } catch (error) {
            // Preserve the original error if the connection also fails during rollback.
            try { await client.query('ROLLBACK'); } catch (rollbackError) {
                console.error('Registration rollback failed:', rollbackError);
            }
            if (error.code === '23505' && error.constraint === 'users_email_unique_idx') {
                const conflict = new Error('Email is already registered.');
                conflict.code = 'EMAIL_ALREADY_REGISTERED';
                throw conflict;
            }
            throw error;
        } finally {
            client.release();
        }
    }


    async function login({ email, password }) {
        const { rows } = await db.query(
            `SELECT id, name, email, password_hash, created_at, updated_at
             FROM users WHERE lower(email) = $1`,
            [email.trim().toLowerCase()]
        );
        const user = rows[0];
        const matches = await verify(password, user ? user.password_hash : DUMMY_HASH);
        if (!user || !matches) return null;

        return createSession(user, db);
    }

    async function authenticate(token) {
        if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) return null;
        const { rows } = await db.query(
            `SELECT u.id, u.name, u.email, u.created_at, u.updated_at
             FROM user_sessions s JOIN users u ON u.id = s.user_id
             WHERE s.token_hash = $1 AND s.expires_at > CURRENT_TIMESTAMP`,
            [hashToken(token)]
        );
        return rows[0] || null;
    }

    async function logout(token) {
        await db.query('DELETE FROM user_sessions WHERE token_hash = $1', [hashToken(token)]);
    }

    return { registerUser, login, authenticate, logout };
}

module.exports = { ...createAuthService(), createAuthService, createSession, verifyPassword, hashPassword };
