const up = (pgm) => {
    pgm.sql(`
        CREATE TABLE user_sessions (
            token_hash CHAR(64) PRIMARY KEY,
            user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
            expires_at TIMESTAMPTZ NOT NULL
        );
        CREATE INDEX user_sessions_user_id_idx ON user_sessions (user_id);
        CREATE INDEX user_sessions_expires_at_idx ON user_sessions (expires_at);
    `);
};

const down = (pgm) => {
    pgm.sql('DROP TABLE user_sessions;');
};

module.exports = { up, down };
