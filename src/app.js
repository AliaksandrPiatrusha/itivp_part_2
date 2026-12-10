const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const routes = require('./routes');
const notFound = require('./middleware/notFound');
const errorHandler = require('./middleware/errorHandler');
const allowedOrigins = require('./utils/corsOrigins');
const health = require('./health');

const app = express();

app.use(helmet());
app.use(cors({
  origin: allowedOrigins,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));

app.use(express.json({ limit: '100kb' }));

app.get('/health', health);
app.use('/api', routes);

app.get('/', (req, res) => {
  res.json({
    name: 'Clothing Store API',
    endpoints: ['/api/auth', '/api/profile', '/api/users', '/api/products', '/api/cart', '/api/orders', '/api/favorites', '/api/uploads', '/api/colors', '/api/stats'],
    mongoEndpoints: ['/api/mongo/products', '/api/mongo/cart', '/api/mongo/orders']
  });
});

app.use(notFound);
app.use(errorHandler);

module.exports = app;

