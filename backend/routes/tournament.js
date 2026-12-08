const express = require('express');

const router = express.Router();
const controller = require('../controllers/tournamentController');
const authenticate = require('../middleware/authenticate');
const requirePermission = require('../middleware/requireTournamentPermission');

const { tournamentIdRequest, createTournamentRequest, updateTournamentRequest } = require('../requests/tournamentRequest');

router.use(authenticate);
router.use('/:tournamentId', tournamentIdRequest);
router.use('/:tournamentId/teams', require('./team'));
router.use('/:tournamentId/matches', require('./match'));
router.use('/:tournamentId/standings', require('./standing'));
router.post('/', createTournamentRequest, controller.createTournament);
router.get('/', controller.listTournaments);
router.get('/:tournamentId', controller.getTournament);
router.patch('/:tournamentId', updateTournamentRequest, requirePermission('tournament.update'), controller.updateTournament);
router.delete('/:tournamentId', requirePermission('tournament.delete'), controller.deleteTournament);

module.exports = router;
