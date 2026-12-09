require('dotenv').config();

module.exports = {
  development: {
    use_env_variable: 'DATABASE_URL',
    dialect: 'postgres'
  },
  test: {
    use_env_variable: 'TEST_DATABASE_URL',
    dialect: 'postgres',
    logging: false
  },
  production: {
    use_env_variable: 'DATABASE_URL',
    dialect: 'postgres',
    logging: false,
    // Выполненные сиды записываются в таблицу SequelizeData,
    // поэтому повторный запуск контейнера migrate не дублирует данные
    seederStorage: 'sequelize',
    // DB_SSL=false — для PostgreSQL в соседнем Docker-контейнере (лаб. №28)
    dialectOptions: process.env.DB_SSL === 'false'
      ? {}
      : { ssl: { require: true, rejectUnauthorized: false } }
  }
};
