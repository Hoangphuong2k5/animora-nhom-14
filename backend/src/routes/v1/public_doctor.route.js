import express from 'express';
import publicDoctorController from '../../controllers/public_doctor.controller.js';

const router = express.Router();

router.get('/', publicDoctorController.getPublicDoctors);
router.get('/reviews', publicDoctorController.getPublicPublishedReviews);
router.get('/:id', publicDoctorController.getPublicDoctorById);

export default router;
