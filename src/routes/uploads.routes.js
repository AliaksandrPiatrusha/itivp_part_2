const express = require('express');
const controller = require('../controllers/uploads.controller');
const asyncHandler = require('../utils/asyncHandler');
const auth = require('../middleware/auth');
const isAdmin = require('../middleware/isAdmin');

const router = express.Router();

router.post('/', auth, isAdmin,
  express.raw({ type: controller.TYPES, limit: controller.MAX_SIZE }),
  controller.tooLarge,
  asyncHandler(controller.create));

router.get('/:name', (req, res, next) => {
  if (!/^[\w-]+\.(jpg|png|webp)$/.test(req.params.name)) return next();
  res.set('Cross-Origin-Resource-Policy', 'cross-origin');
  res.sendFile(req.params.name, { root: controller.uploadDir(), maxAge: '7d', immutable: true }, err => {
    if (err) next();
  });
});

module.exports = router;
