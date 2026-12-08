const up = (pgm) => {
    pgm.sql(`
        -- Existing tournaments remain unowned until explicitly assigned.
        ALTER TABLE tournaments
            ADD COLUMN owner_id INTEGER REFERENCES users(id);

        CREATE INDEX tournaments_owner_id_idx ON tournaments (owner_id);

        -- Ownership lives on tournaments; memberships store additional staff.
        CREATE TABLE tournament_members (
            id SERIAL PRIMARY KEY,
            tournament_id INTEGER NOT NULL REFERENCES tournaments(id) ON DELETE CASCADE,
            user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            role VARCHAR(20) NOT NULL CHECK (role IN ('admin', 'editor')),
            created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
            UNIQUE (tournament_id, user_id)
        );

        CREATE INDEX tournament_members_user_id_idx ON tournament_members (user_id);
    `);
};

const down = (pgm) => {
    pgm.sql(`
        DROP TABLE tournament_members;
        ALTER TABLE tournaments DROP COLUMN owner_id;
    `);
};

module.exports = { up, down };
