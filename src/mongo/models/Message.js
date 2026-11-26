const { Schema, model } = require('mongoose');

const MAX_TEXT_LENGTH = 1000;

const authorSchema = new Schema({
  userId: { type: Number, required: true },
  email: { type: String, required: true },
  role: { type: String, enum: ['user', 'admin'], required: true }
}, { _id: false });

const messageSchema = new Schema({
  room: { type: String, required: true, trim: true, maxlength: 64 },
  author: { type: authorSchema, required: true },
  text: { type: String, required: true, trim: true, maxlength: MAX_TEXT_LENGTH }
}, {
  timestamps: { createdAt: true, updatedAt: false },
  versionKey: false
});

messageSchema.index({ room: 1, createdAt: -1 });

messageSchema.statics.history = async function (room, limit) {
  const rows = await this.find({ room }).sort({ createdAt: -1 }).limit(limit).lean();
  return rows.reverse();
};

messageSchema.statics.supportDialogs = function () {
  return this.aggregate([
    { $match: { room: /^support:\d+$/ } },
    { $sort: { createdAt: -1 } },
    {
      $group: {
        _id: '$room',
        lastText: { $first: '$text' },
        lastAt: { $first: '$createdAt' },
        messages: { $sum: 1 },
        email: { $max: { $cond: [{ $eq: ['$author.role', 'user'] }, '$author.email', null] } }
      }
    },
    { $sort: { lastAt: -1 } }
  ]);
};

const Message = model('Message', messageSchema);
Message.MAX_TEXT_LENGTH = MAX_TEXT_LENGTH;

module.exports = Message;
