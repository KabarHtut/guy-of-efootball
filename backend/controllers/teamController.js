const teamService = require('../services/teamService');
const tournamentService = require('../services/tournamentService');

function createTeamController(service = teamService, tournaments = tournamentService) {
    function handler(action) {
        return async (req, res) => {
            if (!Number.isSafeInteger(req.user?.id) || req.user.id <= 0) {
                return res.status(401).json({ success: false, message: 'Authentication required.' });
            }
            try {
                const tournamentId = Number(req.params.tournamentId);
                const id = Number(req.params.teamId);
                if (action === 'list' || action === 'get') {
                    const tournament = await tournaments.getTournament(tournamentId, req.user.id);
                    if (!tournament) {
                        return res.status(404).json({ success: false, message: 'Tournament not found.' });
                    }
                }
                let data;
                switch (action) {
                    case 'create': data = await service.createTeam(tournamentId, req.body); break;
                    case 'list': data = await service.listTeams(tournamentId); break;
                    case 'get': data = await service.getTeam(id, tournamentId); break;
                    case 'update': data = await service.updateTeam(id, tournamentId, req.body); break;
                    case 'remove': data = await service.deleteTeam(id, tournamentId); break;
                }
                if (!data) return res.status(404).json({ success: false, message: 'Team not found.' });
                return res.status(action === 'create' ? 201 : 200).json({ success: true, data });
            } catch (error) {
                if (error.code === 'TEAM_HAS_DEPENDENCIES') {
                    return res.status(409).json({ success: false, message: error.message });
                }
                console.error('Team operation failed:', error);
                return res.status(500).json({ success: false, message: 'Unable to process team.' });
            }
        };
    }

    return {
        createTeam: handler('create'), listTeams: handler('list'), getTeam: handler('get'),
        updateTeam: handler('update'), deleteTeam: handler('remove'),
    };
}

module.exports = { ...createTeamController(), createTeamController };
