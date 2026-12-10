'use strict';

const TITLE = 'Кроссовки Runner';

const setColorImages = (queryInterface, colorImages) =>
  queryInterface.bulkUpdate('Products', { colorImages: JSON.stringify(colorImages) }, { title: TITLE });

module.exports = {
  async up(queryInterface) {
    await setColorImages(queryInterface, { 'чёрный': '/products/sneakers-runner--black.jpg' });
  },

  async down(queryInterface) {
    await setColorImages(queryInterface, {
      'чёрный': '/products/sneakers-runner--black.jpg',
      'синий': '/products/sneakers-runner--blue.jpg'
    });
  }
};
