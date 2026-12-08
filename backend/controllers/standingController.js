const standingService = require('../services/standingService');
const tournamentService = require('../services/tournamentService');

function createStandingController(service = standingService, tournaments = tournamentService) {
    function handler(action) {
        return async (req, res) => {
            if (!Number.isSafeInteger(req.user?.id) || req.user.id <= 0) {
                return res.status(401).json({ success: false, message: 'Authentication required.' });
            }
            try {
                const tournamentId = Number(req.params.tournamentId);
                const teamId = Number(req.params.teamId);
                const tournament = await tournaments.getTournament(tournamentId, req.user.id);
                if (!tournament) return res.status(404).json({ success: false, message: 'Tournament not found.' });
                if (tournament.type !== 'league') {
                    return res.status(400).json({ success: false, message: 'Standings are only available for league tournaments.' });
                }
                let data;
                switch (action) {
                    case 'list': data = await service.listStandings(tournamentId); break;
                    case 'get': data = await service.getStanding(teamId, tournamentId); break;
                }
                if (!data) return res.status(404).json({ success: false, message: 'Standing not found.' });
                return res.status(200).json({ success: true, data });
            } catch (error) {
                console.error('Standing operation failed:', error);
                return res.status(500).json({ success: false, message: 'Unable to process standing.' });
            }
        };
    }
    return {
        listStandings: handler('list'), getStanding: handler('get'),
    };
}

module.exports = { ...createStandingController(), createStandingController };
