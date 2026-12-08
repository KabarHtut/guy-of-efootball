const permissions = {
    'tournament.update': ['owner'],
    'tournament.delete': ['owner'],
    'ownership.transfer': ['owner'],
    'admin.manage': ['owner'],
    'editor.manage': ['owner', 'admin'],
    'team.manage': ['owner', 'admin', 'editor'],
    'match.manage': ['owner', 'admin', 'editor'],
    'result.manage': ['owner', 'admin', 'editor'],
};

function hasTournamentPermission(role, action) {
    return Object.hasOwn(permissions, action)
        && permissions[action].includes(role);
}

function isTournamentAction(action) {
    return Object.hasOwn(permissions, action);
}

module.exports = { hasTournamentPermission, isTournamentAction };
