const matchService = require('../services/matchService');
const tournamentService = require('../services/tournamentService');

function createMatchController(service = matchService, tournaments = tournamentService) {
    function handler(action) {
        return async (req, res) => {
            if (!Number.isSafeInteger(req.user?.id) || req.user.id <= 0) {
                return res.status(401).json({ success: false, message: 'Authentication required.' });
            }
            try {
                const tournamentId = Number(req.params.tournamentId);
                const id = Number(req.params.matchId);
                if (action === 'list' || action === 'get') {
                    if (!await tournaments.getTournament(tournamentId, req.user.id)) {
                        return res.status(404).json({ success: false, message: 'Tournament not found.' });
                    }
                }
                let data;
                switch (action) {
                    case 'create': data = await service.createMatch(tournamentId, req.body); break;
                    case 'list': data = await service.listMatches(tournamentId); break;
                    case 'get': data = await service.getMatch(id, tournamentId); break;
                    case 'update': data = await service.updateMatch(id, tournamentId, req.body); break;
                    case 'remove': data = await service.deleteMatch(id, tournamentId); break;
                }
                if (!data) return res.status(404).json({ success: false, message: 'Match not found.' });
                return res.status(action === 'create' ? 201 : 200).json({ success: true, data });
            } catch (error) {
                if (error.code === 'INVALID_MATCH' || error.code === 'MATCH_HAS_DEPENDENCIES') {
                    return res.status(error.code === 'INVALID_MATCH' ? 400 : 409).json({ success: false, message: error.message });
                }
                console.error('Match operation failed:', error);
                return res.status(500).json({ success: false, message: 'Unable to process match.' });
            }
        };
    }
    return {
        createMatch: handler('create'), listMatches: handler('list'), getMatch: handler('get'),
        updateMatch: handler('update'), deleteMatch: handler('remove'),
    };
}

module.exports = { ...createMatchController(), createMatchController };
