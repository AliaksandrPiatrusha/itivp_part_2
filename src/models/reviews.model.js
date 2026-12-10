const { Review, User } = require('../db/models');

const authorName = email => (email ? email.split('@')[0] : 'Покупатель');

const toDTO = review => review && {
  id: review.id,
  productId: review.productId,
  userId: review.userId,
  author: authorName(review.user?.email),
  rating: review.rating,
  comment: review.comment,
  createdAt: review.createdAt,
  updatedAt: review.updatedAt
};

const userInclude = { model: User, as: 'user', attributes: ['email'] };

const summarize = reviews => {
  const distribution = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  reviews.forEach(r => { distribution[r.rating] += 1; });
  const total = reviews.length;
  const average = total === 0 ? null : Math.round((reviews.reduce((s, r) => s + r.rating, 0) / total) * 10) / 10;
  return { total, average, distribution };
};

const findByProduct = async productId => {
  const reviews = await Review.findAll({
    where: { productId },
    include: userInclude,
    order: [['createdAt', 'DESC'], ['id', 'DESC']]
  });
  return { reviews: reviews.map(toDTO), summary: summarize(reviews) };
};

const findOne = (productId, id) => Review.findOne({ where: { id, productId }, include: userInclude });

const findByUser = (productId, userId) => Review.findOne({ where: { productId, userId } });

const create = async data => {
  const review = await Review.create(data);
  return toDTO(await Review.findByPk(review.id, { include: userInclude }));
};

const update = async (review, data) => {
  await review.update(data);
  return toDTO(await review.reload({ include: userInclude }));
};

const remove = review => review.destroy();

module.exports = { toDTO, findByProduct, findOne, findByUser, create, update, remove };
