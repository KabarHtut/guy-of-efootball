/**
 * @type {import('node-pg-migrate').ColumnDefinitions | undefined}
 */
const shorthands = undefined;

/**
 * @param pgm {import('node-pg-migrate').MigrationBuilder}
 * @param run {() => void | undefined}
 * @returns {Promise<void> | void}
 */
const up = (pgm) => {
    pgm.sql(`
      CREATE TABLE tournaments (
          id SERIAL PRIMARY KEY,

          name VARCHAR(150) NOT NULL,

          type VARCHAR(20) NOT NULL
              CHECK (type IN ('league', 'knockout')),

          status VARCHAR(20) NOT NULL DEFAULT 'draft'
              CHECK (status IN (
                  'draft',
                  'active',
                  'completed'
              )),

          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
  `);
};

/**
 * @param pgm {import('node-pg-migrate').MigrationBuilder}
 * @param run {() => void | undefined}
 * @returns {Promise<void> | void}
 */
const down = (pgm) => {
    pgm.sql("DROP TABLE tournaments;");
};

module.exports = {
    shorthands,
    up,
    down,
};
