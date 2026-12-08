const up = (pgm) => {
    pgm.sql(`
        CREATE TABLE matches (
            id SERIAL PRIMARY KEY,

            tournament_id INTEGER NOT NULL REFERENCES tournaments(id),

            round VARCHAR(20)
                CHECK (round IN (
                    'ROUND_16',
                    'QUARTER_FINAL',
                    'SEMI_FINAL',
                    'FINAL'
                )),

            home_team_id INTEGER REFERENCES teams(id),
            away_team_id INTEGER REFERENCES teams(id),

            home_score INTEGER CHECK (home_score >= 0),
            away_score INTEGER CHECK (away_score >= 0),

            winner_id INTEGER REFERENCES teams(id),

            status VARCHAR(20) NOT NULL DEFAULT 'scheduled'
                CHECK (status IN ('scheduled', 'live', 'completed')),

            next_match_id INTEGER REFERENCES matches(id),

            CHECK (home_team_id <> away_team_id),
            CHECK (next_match_id <> id),
            CHECK (
                winner_id IS NULL
                OR (home_team_id IS NOT NULL AND winner_id = home_team_id)
                OR (away_team_id IS NOT NULL AND winner_id = away_team_id)
            )
        );

        CREATE INDEX matches_tournament_id_idx ON matches (tournament_id);
        CREATE INDEX matches_home_team_id_idx ON matches (home_team_id);
        CREATE INDEX matches_away_team_id_idx ON matches (away_team_id);
        CREATE INDEX matches_winner_id_idx ON matches (winner_id);
        CREATE INDEX matches_next_match_id_idx ON matches (next_match_id);
    `);
};

const down = (pgm) => {
    pgm.sql("DROP TABLE matches;");
};

module.exports = { up, down };
