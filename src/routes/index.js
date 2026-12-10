const { Router } = require('express');
const authRoutes = require('./auth.routes');
const usersRoutes = require('./users.routes');
const productsRoutes = require('./products.routes');
const cartRoutes = require('./cart.routes');
const ordersRoutes = require('./orders.routes');
const favoritesRoutes = require('./favorites.routes');
const uploadsRoutes = require('./uploads.routes');
const colorsRoutes = require('./colors.routes');
const statsRoutes = require('./stats.routes');
const mongoRoutes = require('../mongo/routes');
const auth = require('../middleware/auth');
const asyncHandler = require('../utils/asyncHandler');
const authController = require('../controllers/auth.controller');

const router = Router();

router.use('/auth', authRoutes);
router.get('/profile', auth, asyncHandler(authController.profile));
router.use('/users', usersRoutes);
router.use('/products', productsRoutes);
router.use('/cart', cartRoutes);
router.use('/orders', ordersRoutes);
router.use('/favorites', favoritesRoutes);
router.use('/uploads', uploadsRoutes);
router.use('/colors', colorsRoutes);
router.use('/stats', statsRoutes);
router.use('/mongo', mongoRoutes);

module.exports = router;
