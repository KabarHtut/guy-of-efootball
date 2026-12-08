const express = require('express');
const router = express.Router({ mergeParams: true });
const controller = require('../controllers/teamController');
const requirePermission = require('../middleware/requireTournamentPermission');
const { teamIdRequest, createTeamRequest, updateTeamRequest } = require('../requests/teamRequest');

// Parent tournament router authenticates and validates :tournamentId.
router.use('/:teamId', teamIdRequest);
router.get('/', controller.listTeams);
router.get('/:teamId', controller.getTeam);
router.post('/', createTeamRequest, requirePermission('team.manage'), controller.createTeam);
router.patch('/:teamId', updateTeamRequest, requirePermission('team.manage'), controller.updateTeam);
router.delete('/:teamId', requirePermission('team.manage'), controller.deleteTeam);

module.exports = router;
