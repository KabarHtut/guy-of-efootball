const up = (pgm) => {
    pgm.sql(`
        CREATE TABLE standings (
            id SERIAL PRIMARY KEY,

            tournament_id INTEGER NOT NULL REFERENCES tournaments(id),
            team_id INTEGER NOT NULL REFERENCES teams(id),

            played INTEGER NOT NULL DEFAULT 0 CHECK (played >= 0),
            won INTEGER NOT NULL DEFAULT 0 CHECK (won >= 0),
            drawn INTEGER NOT NULL DEFAULT 0 CHECK (drawn >= 0),
            lost INTEGER NOT NULL DEFAULT 0 CHECK (lost >= 0),

            goals_for INTEGER NOT NULL DEFAULT 0 CHECK (goals_for >= 0),
            goals_against INTEGER NOT NULL DEFAULT 0 CHECK (goals_against >= 0),
            goal_difference INTEGER GENERATED ALWAYS AS
                (goals_for - goals_against) STORED,

            points INTEGER NOT NULL DEFAULT 0,

            UNIQUE (tournament_id, team_id)
        );

        CREATE INDEX standings_team_id_idx ON standings (team_id);
    `);
};

const down = (pgm) => {
    pgm.sql("DROP TABLE standings;");
};

module.exports = { up, down };
