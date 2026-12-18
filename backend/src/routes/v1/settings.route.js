import express from 'express';
import publicSettingsController from '../../controllers/public_settings.controller.js';

const router = express.Router();

router.get('/', publicSettingsController.getPublicSettings);
router.get('/public', publicSettingsController.getPublicSettings);

export default router;
