'use strict';

const bcrypt = require('bcrypt');

const DETAILS = {
  'Футболка Oversize': {
    colors: ['чёрный', 'белый', 'бежевый', 'графитовый'],
    description: 'Свободная футболка из плотного хлопка 220 г/м² с заниженной линией плеча. Не просвечивает, держит форму после стирки. Состав: 100% хлопок.'
  },
  'Джинсы Slim Fit': {
    colors: ['синий', 'голубой', 'чёрный'],
    description: 'Зауженные джинсы со средней посадкой. Плотный деним с добавлением эластана, пять карманов, застёжка на молнию. Состав: 98% хлопок, 2% эластан.'
  },
  'Худи Basic': {
    colors: ['серый', 'чёрный', 'молочный', 'оливковый'],
    description: 'Худи с капюшоном и карманом-кенгуру. Мягкий трикотаж с начёсом внутри, манжеты и низ на резинке. Состав: 80% хлопок, 20% полиэстер.'
  },
  'Футболка Basic белая': {
    colors: ['белый', 'чёрный', 'серый'],
    description: 'Базовая футболка прямого кроя с круглым вырезом. Тонкий дышащий трикотаж на каждый день. Состав: 100% хлопок.'
  },
  'Футболка с принтом City': {
    colors: ['серый', 'белый'],
    description: 'Футболка с графичным принтом ночного города на груди. Принт выполнен методом шелкографии и не трескается. Состав: 100% хлопок.'
  },
  'Поло классическое': {
    colors: ['тёмно-синий', 'белый', 'бордовый'],
    description: 'Классическое поло из пике с планкой на две пуговицы и трикотажным воротником. Подходит для офиса и отдыха. Состав: 95% хлопок, 5% эластан.'
  },
  'Лонгслив Rib': {
    colors: ['бежевый', 'молочный', 'чёрный', 'лавандовый'],
    description: 'Облегающий лонгслив в рубчик с длинным рукавом. Хорошо тянется и подходит для многослойных образов. Состав: 95% вискоза, 5% эластан.'
  },
  'Джинсы Straight': {
    colors: ['голубой', 'синий'],
    description: 'Прямые джинсы классической посадки из жёсткого денима без эластана. Со временем садятся по фигуре. Состав: 100% хлопок.'
  },
  'Джинсы Mom Fit': {
    colors: ['синий', 'голубой', 'белый'],
    description: 'Джинсы с высокой посадкой, свободные в бёдрах и зауженные к низу. Укороченная длина. Состав: 99% хлопок, 1% эластан.'
  },
  'Джинсы Wide Leg': {
    colors: ['чёрный', 'синий'],
    description: 'Широкие джинсы от бедра с высокой посадкой и длиной в пол. Плотный деним, металлическая фурнитура. Состав: 100% хлопок.'
  },
  'Худи Oversize на молнии': {
    colors: ['чёрный', 'графитовый', 'хаки'],
    description: 'Объёмное худи на молнии с двойным капюшоном и боковыми карманами. Плотный футер с начёсом. Состав: 70% хлопок, 30% полиэстер.'
  },
  'Свитшот College': {
    colors: ['зелёный', 'тёмно-синий', 'бордовый'],
    description: 'Свитшот в университетском стиле с вышитой надписью College. Круглый вырез, манжеты в рубчик. Состав: 85% хлопок, 15% полиэстер.'
  },
  'Куртка джинсовая': {
    colors: ['синий', 'голубой', 'чёрный'],
    description: 'Джинсовая куртка классического кроя на пуговицах с нагрудными карманами. Носится круглый год. Состав: 100% хлопок.'
  },
  'Пуховик Urban': {
    colors: ['хаки', 'чёрный', 'бежевый'],
    description: 'Тёплый пуховик до середины бедра с капюшоном и ветрозащитной планкой. Утеплитель — натуральный пух и перо 80/20, держит до −25 °C.'
  },
  'Ветровка Light': {
    colors: ['красный', 'жёлтый', 'чёрный'],
    description: 'Лёгкая ветровка из водоотталкивающей ткани с капюшоном на кулиске. Складывается в собственный карман. Состав: 100% полиэстер.'
  },
  'Кеды Canvas': {
    colors: ['белый', 'чёрный', 'красный'],
    description: 'Классические кеды из плотного хлопкового канваса на вулканизированной резиновой подошве. Мягкая стелька с поддержкой стопы.'
  },
  'Кроссовки Runner': {
    colors: ['серый', 'чёрный', 'синий'],
    description: 'Беговые кроссовки с дышащим сетчатым верхом и амортизирующей подошвой из EVA. Подходят для тренировок и повседневной носки.'
  }
};

const REVIEWERS = ['olga@example.com', 'dmitry@example.com', 'katya@example.com', 'sergey@example.com'];

const REVIEWS = [
  ['Футболка Oversize', 0, 5, 'Отличная плотная ткань, после стирки не села. Взяла чёрную и бежевую.'],
  ['Футболка Oversize', 1, 4, 'Хорошая футболка, но размер большемерит — берите на один меньше.'],
  ['Футболка Oversize', 2, 5, 'Сидит как на фото, приятная к телу.'],
  ['Футболка Oversize', 'demo', 5, 'Ношу каждый день, цвет не вымывается.'],
  ['Джинсы Slim Fit', 1, 5, 'Наконец нашёл джинсы, которые хорошо сидят. Тянутся, но не вытягиваются.'],
  ['Джинсы Slim Fit', 3, 4, 'Качество хорошее, длина немного великовата.'],
  ['Джинсы Slim Fit', 2, 3, 'Нормальные, но цвет темнее, чем на картинке.'],
  ['Худи Basic', 0, 5, 'Очень тёплое и мягкое, начёс приятный.'],
  ['Худи Basic', 3, 5, 'Брал серое и оливковое, оба отличные.'],
  ['Худи Basic', 'demo', 4, 'Хорошее худи, капюшон мог бы быть глубже.'],
  ['Футболка Basic белая', 2, 4, 'Для базы отлично, немного тонковата.'],
  ['Футболка Basic белая', 0, 5, 'Белая и правда белая, не просвечивает под рубашкой.'],
  ['Поло классическое', 1, 5, 'Ношу в офис, выглядит аккуратно.'],
  ['Поло классическое', 3, 4, 'Хорошее поло, воротник держит форму.'],
  ['Лонгслив Rib', 2, 5, 'Сидит по фигуре, ткань очень приятная.'],
  ['Лонгслив Rib', 0, 4, 'Красивый цвет, но рукава длинноваты.'],
  ['Джинсы Straight', 3, 5, 'Классика, жёсткий деним как раньше.'],
  ['Джинсы Straight', 1, 3, 'Первые дни жмут, потом разнашиваются.'],
  ['Джинсы Mom Fit', 0, 5, 'Высокая посадка, очень удобные.'],
  ['Джинсы Mom Fit', 2, 5, 'Взяла голубые, идеальная длина при росте 165.'],
  ['Джинсы Mom Fit', 'demo', 4, 'Хорошие, но маломерят в талии.'],
  ['Джинсы Wide Leg', 2, 4, 'Очень модные, но длинные — нужен каблук.'],
  ['Худи Oversize на молнии', 1, 5, 'Объёмное, тёплое, молния не заедает.'],
  ['Худи Oversize на молнии', 3, 5, 'Лучшее худи из того, что у меня было.'],
  ['Свитшот College', 0, 4, 'Вышивка аккуратная, цвет насыщенный.'],
  ['Свитшот College', 2, 5, 'Ношу с джинсами, очень нравится.'],
  ['Куртка джинсовая', 3, 5, 'Классическая джинсовка, плотная.'],
  ['Куртка джинсовая', 1, 4, 'Хорошая куртка, пуговицы немного тугие.'],
  ['Пуховик Urban', 1, 5, 'Тёплый, в −20 не мёрзну.'],
  ['Пуховик Urban', 0, 5, 'Лёгкий и тёплый, капюшон с хорошей защитой от ветра.'],
  ['Пуховик Urban', 3, 4, 'Отличный пуховик, хотелось бы больше карманов.'],
  ['Ветровка Light', 2, 4, 'Лёгкая, от дождя спасает. Жаль, что сейчас нет в наличии.'],
  ['Кеды Canvas', 0, 5, 'Удобные, ношу всё лето.'],
  ['Кеды Canvas', 3, 4, 'Хорошие кеды, первые дни натирали.'],
  ['Кеды Canvas', 'demo', 5, 'Белые кеды — классика, отстирываются легко.'],
  ['Кроссовки Runner', 1, 5, 'Бегаю в них 3 раза в неделю, амортизация отличная.'],
  ['Кроссовки Runner', 2, 4, 'Лёгкие и удобные, размер в размер.'],
  ['Кроссовки Runner', 3, 5, 'Хорошо дышат, нога не потеет.']
];

const DAY = 24 * 60 * 60 * 1000;

module.exports = {
  async up(queryInterface) {
    const { sequelize } = queryInterface;
    const now = Date.now();

    for (const [title, { colors, description }] of Object.entries(DETAILS)) {
      await sequelize.query(
        'UPDATE "Products" SET colors = CAST(:colors AS json), description = :description, "updatedAt" = NOW() WHERE title = :title',
        { replacements: { colors: JSON.stringify(colors), description, title } }
      );
    }

    const passwordHash = await bcrypt.hash(process.env.DEMO_USER_PASSWORD || 'User123!', 10);
    await queryInterface.bulkInsert('Users', REVIEWERS.map(email => ({
      email, passwordHash, role: 'user', createdAt: new Date(now), updatedAt: new Date(now)
    })), { ignoreDuplicates: true });

    const demoEmail = process.env.DEMO_USER_EMAIL || 'user@shop.local';
    const [users] = await sequelize.query(
      'SELECT id, email FROM "Users" WHERE email IN (:emails)',
      { replacements: { emails: [...REVIEWERS, demoEmail] } }
    );
    const userIds = new Map(users.map(u => [u.email, u.id]));
    const [products] = await sequelize.query(
      'SELECT id, title FROM "Products" WHERE title IN (:titles)',
      { replacements: { titles: Object.keys(DETAILS) } }
    );
    const productIds = new Map(products.map(p => [p.title, p.id]));

    const rows = REVIEWS.map(([title, who, rating, comment], index) => {
      const email = who === 'demo' ? demoEmail : REVIEWERS[who];
      const date = new Date(now - (REVIEWS.length - index) * DAY);
      return { userId: userIds.get(email), productId: productIds.get(title), rating, comment, createdAt: date, updatedAt: date };
    }).filter(r => r.userId && r.productId);

    if (rows.length > 0) await queryInterface.bulkInsert('Reviews', rows, { ignoreDuplicates: true });
  },

  async down(queryInterface) {
    const { sequelize } = queryInterface;
    const demoEmail = process.env.DEMO_USER_EMAIL || 'user@shop.local';
    await sequelize.query(
      'DELETE FROM "Reviews" WHERE "userId" IN (SELECT id FROM "Users" WHERE email = :email)',
      { replacements: { email: demoEmail } }
    );
    await queryInterface.bulkDelete('Users', { email: REVIEWERS }, {});
    for (const title of Object.keys(DETAILS)) {
      await sequelize.query(
        `UPDATE "Products" SET colors = json_build_array(colors->>0), description = '' WHERE title = :title AND json_array_length(colors) > 0`,
        { replacements: { title } }
      );
    }
  }
};
