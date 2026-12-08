# Tournament users and roles

Run `npm run migrate` from `backend` to apply the new migrations. No default
accounts or passwords are created. Store only securely generated password hashes
in `users.password_hash`, never plaintext passwords. Email uniqueness ignores case.

Roles belong to a tournament, not globally to a user:

| Action | Owner | Admin | Editor |
| --- | --- | --- | --- |
| Edit tournament settings | Yes | No | No |
| Delete tournament | Yes | No | No |
| Transfer ownership | Yes | No | No |
| Add/remove/change admins | Yes | No | No |
| Add/remove editors | Yes | Yes | No |
| Manage teams, matches, results | Yes | Yes | Yes |

`tournaments.owner_id` is the single source of ownership. `tournament_members`
stores admin/editor assignments and allows only one membership per user per
tournament. Owners have full permissions regardless of any membership row.

Existing tournaments keep a NULL owner so no user is assigned ownership
implicitly. Assign their owner explicitly before managing them. Future tournament
creation handlers must set `owner_id` from the authenticated user, not the request
body. A user referenced as an owner cannot be deleted until ownership is handled.

## API integration

`POST /api/user/register` creates a user from JSON `name`, `email`, and `password`.
Names are trimmed, emails are trimmed and lowercased, and passwords must contain
at least 8 characters and at most 1024 UTF-8 bytes. Passwords are stored as salted
scrypt hashes with parameters in `scrypt$N$r$p$salt$hex` format. Successful requests
return HTTP 201 with
`{ success: true, data: { token, token_type: "Bearer", expires_at, user } }`,
automatically signing the new user in. The user object contains public fields only.
User creation and session creation run in one transaction; a session failure rolls
back the new account. Invalid input returns 400; duplicate emails return 409.

## Authentication

Apply migrations from `backend` with `npm.cmd run migrate` before using registration or login.

- `POST /api/user/login`: JSON `{ "email": "player@example.com", "password": "password123" }`.
  Returns `{ success: true, data: { token, token_type: "Bearer", expires_at, user } }`.
  Invalid input returns 400; unknown email and wrong password both return 401 with
  the same message.
- `GET /api/user/me`: returns the authenticated public user profile.
- `POST /api/user/logout`: revokes the current session. Other login sessions remain active.

Send `Authorization: Bearer <token>` on protected requests. Sessions expire after
7 days. Only SHA-256 token hashes are stored in `user_sessions`; plaintext tokens
are returned once at registration or login. Expired, revoked, and unknown tokens return 401.
Expired session rows can be periodically removed with
`DELETE FROM user_sessions WHERE expires_at <= CURRENT_TIMESTAMP`.

`middleware/authenticate.js` verifies the session and populates `req.user` with
the public user profile, including its integer database ID. Database errors return
500 rather than treating unavailable storage as invalid credentials. Never trust
a user ID or role sent by the client as authentication.

Tournament CRUD endpoints are implemented at `/api/tournament` and require a
Bearer token:

- `POST /`: create with `{ "name": "Cup", "type": "league" }` (or `knockout`).
  The verified user becomes owner; initial status is `draft`. Returns 201.
- `GET /`: list tournaments owned by or assigned to the current user.
- `GET /:tournamentId`: get a tournament visible to the current user; otherwise 404.
- `PATCH /:tournamentId`: owner only; update any of `name`, `type`, `status`.
  Status accepts `draft`, `active`, or `completed`.
- `DELETE /:tournamentId`: owner only; returns the deleted ID. Dependent teams,
  matches, or standings prevent deletion and return 409; no records are cascaded
  except memberships. Remove dependent records first.

Unknown request fields are rejected, including client-supplied ownership.
Attach authentication before permission middleware for additional management
handlers. Before exposing authentication to
the public internet, configure HTTPS and login rate limiting at the ingress or
application layer; this implementation does not include a login rate limiter.

Example wiring once management handlers exist:

```js
const requirePermission = require('./middleware/requireTournamentPermission');
const authenticate = require('./middleware/authenticate');

router.patch('/:tournamentId/results/:matchId',
    authenticate,
    requirePermission('result.manage'),
    updateResult
);
```

Permission actions are defined in `authorization/tournamentPermissions.js`.
The middleware queries the current database role for every request and denies
unauthenticated users and nonmembers. The route parameter must be `tournamentId`.

Handlers must also scope every team/match/result query to the authorized
tournament (`WHERE id = $1 AND tournament_id = $2`), to prevent updating a resource
from a different tournament by changing its ID. This middleware authorizes the
tournament, not arbitrary nested resource IDs.

Use distinct handlers/actions for managing admins and editors. An editor-management
handler must only insert/update/delete rows with `role = 'editor'`; it must never
accept an arbitrary role, promote a user to admin, demote an existing admin, or
change the owner. Admin assignments require `admin.manage` (owner only).

Ownership transfer must run in a transaction, lock the tournament row, recheck
the acting owner, verify the target user exists, and update `owner_id`. Decide
explicitly whether the old owner should become an admin; no implicit demotion or
retained membership is implemented here.

Tournament deletion currently also requires handling dependent teams/matches/
standings in a transaction; the existing foreign keys deliberately prevent
silently deleting those records. Memberships alone cascade on tournament deletion.

Run `npm test` to check the permission matrix and middleware without database
access. Migration SQL has not been executed against the configured database.
