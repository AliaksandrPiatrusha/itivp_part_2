'use strict';

const IMAGES = {
  'Футболка Oversize': 'tshirt-oversize',
  'Джинсы Slim Fit': 'jeans-slim',
  'Худи Basic': 'hoodie-basic',
  'Футболка Basic белая': 'tshirt-basic-white',
  'Футболка с принтом City': 'tshirt-print-city',
  'Поло классическое': 'polo-classic',
  'Лонгслив Rib': 'longsleeve-rib',
  'Джинсы Straight': 'jeans-straight',
  'Джинсы Mom Fit': 'jeans-mom',
  'Джинсы Wide Leg': 'jeans-wide',
  'Худи Oversize на молнии': 'hoodie-zip',
  'Свитшот College': 'sweatshirt-college',
  'Куртка джинсовая': 'jacket-denim',
  'Пуховик Urban': 'puffer-urban',
  'Ветровка Light': 'windbreaker-light',
  'Кеды Canvas': 'sneakers-canvas',
  'Кроссовки Runner': 'sneakers-runner'
};

const PHOTO_COLORS = {
  'Худи Oversize на молнии': { up: ['графитовый', 'чёрный', 'хаки'], down: ['чёрный', 'графитовый', 'хаки'] },
  'Пуховик Urban': { up: ['чёрный', 'хаки', 'бежевый'], down: ['хаки', 'чёрный', 'бежевый'] }
};

module.exports = {
  async up(queryInterface) {
    for (const [title, file] of Object.entries(IMAGES)) {
      await queryInterface.bulkUpdate('Products', { imageUrl: `/products/${file}.jpg` }, { title });
    }
    for (const [title, colors] of Object.entries(PHOTO_COLORS)) {
      await queryInterface.bulkUpdate('Products', { colors: JSON.stringify(colors.up) }, { title });
    }
  },

  async down(queryInterface) {
    for (const title of Object.keys(IMAGES)) {
      await queryInterface.bulkUpdate('Products', { imageUrl: '' }, { title });
    }
    for (const [title, colors] of Object.entries(PHOTO_COLORS)) {
      await queryInterface.bulkUpdate('Products', { colors: JSON.stringify(colors.down) }, { title });
    }
  }
};
