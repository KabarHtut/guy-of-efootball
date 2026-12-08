// Keep this document aligned with routes, request validators and response envelopes.
const ref = (name) => ({ $ref: `#/components/schemas/${name}` });
const id = { type: 'integer', minimum: 1, maximum: 2147483647, example: 1 };
const name = { type: 'string', minLength: 1, maxLength: 150 };
const date = { type: 'string', format: 'date-time' };
const object = (properties, extra = {}) => ({ type: 'object', properties, ...extra });
const json = (schema) => ({ 'application/json': { schema } });
const response = (description, schema) => ({ description, content: json(schema) });
const envelope = (schema) => object({ success: { type: 'boolean', enum: [true] }, data: schema }, { required: ['success', 'data'] });
const error = (description) => response(description, ref('Error'));
const body = (schema, example) => ({ required: true, content: { 'application/json': { schema, ...(example ? { example } : {}) } } });
const parameter = (key) => ({ name: key, in: 'path', required: true, schema: id });

const tournamentFields = { name, type: { type: 'string', enum: ['league', 'knockout'] } };
const tournamentStatus = { type: 'string', enum: ['draft', 'active', 'completed'] };
const teamFields = { name, logo: { type: 'string', nullable: true } };
const matchFields = {
    round: { type: 'string', nullable: true, enum: ['ROUND_16', 'QUARTER_FINAL', 'SEMI_FINAL', 'FINAL', null] },
    home_team_id: { ...id, nullable: true }, away_team_id: { ...id, nullable: true },
    home_score: { type: 'integer', minimum: 0, maximum: 2147483647, nullable: true },
    away_score: { type: 'integer', minimum: 0, maximum: 2147483647, nullable: true },
    winner_id: { ...id, nullable: true },
    status: { type: 'string', enum: ['scheduled', 'live', 'completed'] },
    next_match_id: { ...id, nullable: true },
};
const schemas = {
    Error: object({ success: { type: 'boolean', enum: [false] }, message: { type: 'string' } }, { required: ['message'], description: 'Permission middleware may return only message.' }),
    User: object({ id, name, email: { type: 'string', format: 'email' }, created_at: date, updated_at: date }),
    Session: object({ token: { type: 'string', pattern: '^[a-f0-9]{64}$' }, token_type: { type: 'string', enum: ['Bearer'] }, expires_at: date, user: ref('User') }),
    Register: object({ name, email: { type: 'string', format: 'email', maxLength: 254 }, password: { type: 'string', minLength: 8, description: 'Maximum 1024 UTF-8 bytes.' } }, { required: ['name', 'email', 'password'] }),
    Login: object({ email: { type: 'string', format: 'email', maxLength: 254 }, password: { type: 'string', minLength: 1, description: 'Maximum 1024 UTF-8 bytes.' } }, { required: ['email', 'password'] }),
    Tournament: object({ id, ...tournamentFields, status: tournamentStatus, owner_id: id, created_at: date, updated_at: date }),
    CreateTournament: object(tournamentFields, { required: ['name', 'type'], additionalProperties: false }),
    UpdateTournament: object({ ...tournamentFields, status: tournamentStatus }, { minProperties: 1, additionalProperties: false }),
    Team: object({ id, tournament_id: id, ...teamFields }),
    CreateTeam: object(teamFields, { required: ['name'], additionalProperties: false }),
    UpdateTeam: object(teamFields, { minProperties: 1, additionalProperties: false }),
    Match: object({ id, tournament_id: id, ...matchFields }),
    CreateMatch: object(matchFields, { additionalProperties: false }),
    UpdateMatch: object(matchFields, { minProperties: 1, additionalProperties: false }),
    Standing: object({ tournament_id: id, team_id: id, team_name: name, team_logo: teamFields.logo,
        ...Object.fromEntries(['played', 'won', 'drawn', 'lost', 'goals_for', 'goals_against', 'points'].map((key) => [key, { type: 'integer', minimum: 0 }])),
        goal_difference: { type: 'integer' },
    }),
};
const paths = {};
function operation(path, method, tag, summary, schema, options = {}) {
    const { status = 200, request, example, public: isPublic = false, description, errors = [] } = options;
    const parameters = [...path.matchAll(/\{(\w+)\}/g)].map((match) => parameter(match[1]));
    const responses = { [status]: response('Success', schema), 500: error('Internal server error') };
    if (!isPublic) responses[401] = error('Missing, invalid or expired Bearer token');
    for (const code of errors) responses[code] = error({ 400: 'Invalid request or match references; standings require a league tournament', 401: 'Invalid email or password', 403: 'Permission denied', 404: 'Resource not found or inaccessible', 409: 'Duplicate email or resource has dependencies' }[code]);
    paths[path] ??= {};
    paths[path][method] = {
        tags: [tag], summary, operationId: `${method}${path.replace(/[^a-zA-Z0-9]/g, '_')}`,
        ...(description ? { description } : {}),
        ...(parameters.length ? { parameters } : {}),
        ...(isPublic ? { security: [] } : {}),
        ...(request ? { requestBody: body(ref(request), example) } : {}), responses,
    };
}

operation('/', 'get', 'Health', 'Check API availability', object({ success: { type: 'boolean' }, message: { type: 'string', example: 'Welcome to the backend API!' } }), { public: true });
operation('/api/user/register', 'post', 'Auth', 'Register and create a session', envelope(ref('Session')), {
    public: true, status: 201, request: 'Register', errors: [400, 409],
    example: { name: 'Mg Mg', email: 'mgmg@example.com', password: 'TestPass123!' },
});
operation('/api/user/login', 'post', 'Auth', 'Log in and create a session', envelope(ref('Session')), {
    public: true, request: 'Login', errors: [400, 401], example: { email: 'mgmg@example.com', password: 'TestPass123!' },
});
operation('/api/user/me', 'get', 'Auth', 'Get the authenticated user', envelope(ref('User')));
operation('/api/user/logout', 'post', 'Auth', 'Revoke the current session', object({ success: { type: 'boolean', enum: [true] }, message: { type: 'string', example: 'Logged out successfully.' } }));

function resource(path, tag, model, param, example, permission) {
    operation(path, 'get', tag, `List ${tag.toLowerCase()}`, envelope({ type: 'array', items: ref(model) }), { errors: [400, 404] });
    operation(path, 'post', tag, `Create ${model.toLowerCase()}`, envelope(ref(model)), { status: 201, request: `Create${model}`, example, errors: [400, 403, 404], description: permission });
    const item = `${path}/{${param}}`;
    operation(item, 'get', tag, `Get ${model.toLowerCase()}`, envelope(ref(model)), { errors: [400, 404] });
    operation(item, 'patch', tag, `Update ${model.toLowerCase()}`, envelope(ref(model)), { request: `Update${model}`, errors: [400, 403, 404], description: permission });
    operation(item, 'delete', tag, `Delete ${model.toLowerCase()}`, envelope(object({ id })), { errors: [400, 403, 404, 409], description: `${permission} Remove dependent records first.` });
}
resource('/api/tournament', 'Tournaments', 'Tournament', 'tournamentId', { name: 'Guys of eFootball League', type: 'league' }, 'Creation assigns the authenticated user as owner. Updating and deleting require owner permission. Reads are limited to owned or joined tournaments.');
resource('/api/tournament/{tournamentId}/teams', 'Teams', 'Team', 'teamId', { name: 'Team Alpha', logo: null }, 'Writing requires owner, admin or editor permission. Reads require tournament access.');
resource('/api/tournament/{tournamentId}/matches', 'Matches', 'Match', 'matchId', { home_team_id: 1, away_team_id: 2, status: 'scheduled' }, 'Writing requires owner, admin or editor permission. Reads require tournament access. Teams and next match must belong to the same tournament; home and away teams must differ. Winner must be one of the participating teams. A match cannot link to itself.');
for (const [suffix, schema, summary] of [
    ['', { type: 'array', items: ref('Standing') }, 'List league standings'],
    ['/{teamId}', ref('Standing'), 'Get team standing'],
]) {
    operation(`/api/tournament/{tournamentId}/standings${suffix}`, 'get', 'Standings', summary, envelope(schema), {
        errors: [400, 404], description: 'Requires tournament access and league type. Calculated from completed matches with both scores: win 3 points, draw 1. Ordered by points, goal difference, goals for, then team ID. Read only.',
    });
}

module.exports = {
    openapi: '3.0.3',
    info: {
        title: 'Guys of eFootball API', version: '1.0.0',
        description: 'Start with Auth: register or log in, copy data.token, then enter the token in Authorize (without the Bearer prefix). Sessions last 7 days. Create a tournament, two teams and a match, update the result, then read league standings. Log out last: it revokes the current token.',
    },
    servers: [{ url: '/', description: 'Current server' }],
    tags: ['Auth', 'Tournaments', 'Teams', 'Matches', 'Standings', 'Health'].map((tag) => ({ name: tag })),
    security: [{ bearerAuth: [] }],
    components: { securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer', description: '64-character opaque session token from register/login. This is not a JWT.' } }, schemas },
    paths,
};
