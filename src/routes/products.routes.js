const { Router } = require('express');
const controller = require('../controllers/products.controller');
const reviews = require('../controllers/reviews.controller');
const asyncHandler = require('../utils/asyncHandler');
const auth = require('../middleware/auth');
const isAdmin = require('../middleware/isAdmin');

const router = Router();

router.get('/', asyncHandler(controller.list));
router.get('/:id', asyncHandler(controller.getOne));
router.post('/', auth, isAdmin, asyncHandler(controller.create));
router.put('/:id', auth, isAdmin, asyncHandler(controller.replace));
router.delete('/:id', auth, isAdmin, asyncHandler(controller.remove));

router.get('/:id/reviews', asyncHandler(reviews.list));
router.post('/:id/reviews', auth, asyncHandler(reviews.create));
router.put('/:id/reviews/:reviewId', auth, asyncHandler(reviews.update));
router.delete('/:id/reviews/:reviewId', auth, asyncHandler(reviews.remove));

module.exports = router;
