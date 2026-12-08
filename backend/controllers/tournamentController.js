const tournamentService = require('../services/tournamentService');

function createTournamentController(service = tournamentService) {
    function handler(action) {
        return async (req, res) => {
            if (!Number.isSafeInteger(req.user?.id) || req.user.id <= 0) {
                return res.status(401).json({ success: false, message: 'Authentication required.' });
            }
            try {
                const id = Number(req.params?.tournamentId);
                let data;
                switch (action) {
                    case 'create': data = await service.createTournament(req.body, req.user.id); break;
                    case 'list': data = await service.listTournaments(req.user.id); break;
                    case 'get': data = await service.getTournament(id, req.user.id); break;
                    case 'update': data = await service.updateTournament(id, req.user.id, req.body); break;
                    case 'remove': data = await service.deleteTournament(id, req.user.id); break;
                }
                if (!data) return res.status(404).json({ success: false, message: 'Tournament not found.' });
                return res.status(action === 'create' ? 201 : 200).json({ success: true, data });
            } catch (error) {
                if (error.code === 'TOURNAMENT_HAS_DEPENDENCIES') {
                    return res.status(409).json({ success: false, message: error.message });
                }
                console.error('Tournament operation failed:', error);
                return res.status(500).json({ success: false, message: 'Unable to process tournament.' });
            }
        };
    }

    return {
        createTournament: handler('create'), listTournaments: handler('list'),
        getTournament: handler('get'), updateTournament: handler('update'),
        deleteTournament: handler('remove'),
    };
}

module.exports = { ...createTournamentController(), createTournamentController };
