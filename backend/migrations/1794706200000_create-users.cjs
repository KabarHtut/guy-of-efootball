const up = (pgm) => {
    pgm.sql(`
        CREATE TABLE users (
            id SERIAL PRIMARY KEY,
            name VARCHAR(150) NOT NULL CHECK (btrim(name) <> ''),
            email VARCHAR(254) NOT NULL CHECK (btrim(email) <> ''),
            password_hash TEXT NOT NULL CHECK (password_hash <> ''),
            created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
        );

        CREATE UNIQUE INDEX users_email_unique_idx ON users (lower(email));
    `);
};

const down = (pgm) => {
    pgm.sql("DROP TABLE users;");
};

module.exports = { up, down };
