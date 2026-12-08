const express = require('express');
const router = express.Router({ mergeParams: true });
const controller = require('../controllers/standingController');
const { standingTeamIdRequest } = require('../requests/standingRequest');

// Parent tournament router authenticates and validates :tournamentId.
router.get('/', controller.listStandings);
router.get('/:teamId', standingTeamIdRequest, controller.getStanding);

module.exports = router;
