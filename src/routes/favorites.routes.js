const { Router } = require('express');
const controller = require('../controllers/favorites.controller');
const asyncHandler = require('../utils/asyncHandler');
const auth = require('../middleware/auth');

const router = Router();

router.use(auth);

router.get('/', asyncHandler(controller.list));
router.post('/', asyncHandler(controller.add));
router.delete('/:productId', asyncHandler(controller.remove));

module.exports = router;
