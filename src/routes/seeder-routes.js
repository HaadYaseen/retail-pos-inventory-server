const express = require('express');
const seederRouter = express.Router();
const SeederController = require('../controllers/seeder-controller');

seederRouter.get('/:organizationId', SeederController.initSeeder);

module.exports = seederRouter;
