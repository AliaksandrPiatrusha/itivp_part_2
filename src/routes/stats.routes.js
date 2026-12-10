const { Router } = require('express');
const controller = require('../controllers/stats.controller');
const asyncHandler = require('../utils/asyncHandler');
const auth = require('../middleware/auth');
const isAdmin = require('../middleware/isAdmin');

const router = Router();

router.get('/', auth, isAdmin, asyncHandler(controller.summary));

module.exports = router;