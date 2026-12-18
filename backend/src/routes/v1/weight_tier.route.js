import express from 'express';
import serviceController from '../../controllers/service.controller.js';

const router = express.Router();

router.get('/', serviceController.getWeightTiers);

export default router;
