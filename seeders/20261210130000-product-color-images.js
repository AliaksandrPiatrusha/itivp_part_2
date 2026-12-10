'use strict';

const SLUGS = {
  'чёрный': 'black', 'белый': 'white', 'молочный': 'milk', 'серый': 'grey', 'графитовый': 'graphite',
  'бежевый': 'beige', 'хаки': 'khaki', 'оливковый': 'olive', 'голубой': 'lightblue', 'синий': 'blue',
  'тёмно-синий': 'navy', 'лавандовый': 'lavender', 'красный': 'red', 'бордовый': 'burgundy', 'жёлтый': 'yellow'
};

const RECOLORED = {
  'Футболка Oversize': ['tshirt-oversize', ['белый', 'бежевый', 'графитовый']],
  'Джинсы Slim Fit': ['jeans-slim', ['голубой', 'чёрный']],
  'Худи Basic': ['hoodie-basic', ['чёрный', 'молочный', 'оливковый']],
  'Футболка Basic белая': ['tshirt-basic-white', ['чёрный', 'серый']],
  'Футболка с принтом City': ['tshirt-print-city', ['белый']],
  'Поло классическое': ['polo-classic', ['белый', 'бордовый']],
  'Лонгслив Rib': ['longsleeve-rib', ['молочный', 'чёрный', 'лавандовый']],
  'Джинсы Straight': ['jeans-straight', ['синий']],
  'Джинсы Mom Fit': ['jeans-mom', ['голубой', 'белый']],
  'Джинсы Wide Leg': ['jeans-wide', ['синий']],
  'Худи Oversize на молнии': ['hoodie-zip', ['чёрный', 'хаки']],
  'Свитшот College': ['sweatshirt-college', ['тёмно-синий', 'бордовый']],
  'Куртка джинсовая': ['jacket-denim', ['голубой', 'чёрный']],
  'Пуховик Urban': ['puffer-urban', ['хаки', 'бежевый']],
  'Ветровка Light': ['windbreaker-light', ['жёлтый', 'чёрный']],
  'Кеды Canvas': ['sneakers-canvas', ['чёрный', 'красный']],
  'Кроссовки Runner': ['sneakers-runner', ['чёрный', 'синий']]
};

const colorImages = (file, colors) =>
  Object.fromEntries(colors.map(color => [color, `/products/${file}--${SLUGS[color]}.jpg`]));

module.exports = {
  async up(queryInterface) {
    for (const [title, [file, colors]] of Object.entries(RECOLORED)) {
      await queryInterface.bulkUpdate('Products', { colorImages: JSON.stringify(colorImages(file, colors)) }, { title });
    }
  },

  async down(queryInterface) {
    for (const title of Object.keys(RECOLORED)) {
      await queryInterface.bulkUpdate('Products', { colorImages: '{}' }, { title });
    }
  }
};
