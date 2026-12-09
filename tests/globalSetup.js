const { execSync } = require('child_process');
const path = require('path');

module.exports = async () => {
  require('./env');
  const run = command => execSync(`npx sequelize-cli ${command}`, {
    cwd: path.resolve(__dirname, '..'),
    env: process.env,
    stdio: 'pipe'
  });
  try {
    run('db:migrate:undo:all');
    run('db:migrate');
  } catch (error) {
    const output = `${error.stdout || ''}${error.stderr || ''}`;
    throw new Error(
      'Не удалось подготовить тестовую БД. Запустите её командой `npm run test:db` '
      + `или задайте TEST_DATABASE_URL.\n${output}`
    );
  }
};
