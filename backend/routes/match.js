const express = require('express');
const router = express.Router({ mergeParams: true });
const controller = require('../controllers/matchController');
const requirePermission = require('../middleware/requireTournamentPermission');
const { matchIdRequest, createMatchRequest, updateMatchRequest } = require('../requests/matchRequest');

// Parent tournament router authenticates and validates :tournamentId.
router.use('/:matchId', matchIdRequest);
router.get('/', controller.listMatches);
router.get('/:matchId', controller.getMatch);
router.post('/', createMatchRequest, requirePermission('match.manage'), controller.createMatch);
router.patch('/:matchId', updateMatchRequest, requirePermission('match.manage'), controller.updateMatch);
router.delete('/:matchId', requirePermission('match.manage'), controller.deleteMatch);

module.exports = router;
