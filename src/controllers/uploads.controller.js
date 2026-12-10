const crypto = require('crypto');
const fs = require('fs/promises');
const path = require('path');
const ApiError = require('../utils/ApiError');

const MAX_SIZE = 5 * 1024 * 1024;
const TYPES = ['image/jpeg', 'image/png', 'image/webp'];

const uploadDir = () => process.env.UPLOAD_DIR || path.join(__dirname, '..', '..', 'uploads');

const detectExtension = buffer => {
  if (buffer.length > 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'jpg';
  if (buffer.length > 8 && buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (buffer.length > 12 && buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP') return 'webp';
  return null;
};

const create = async (req, res) => {
  if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
    throw new ApiError(415, 'Отправьте файл изображения JPEG, PNG или WebP в теле запроса с соответствующим Content-Type');
  }
  const ext = detectExtension(req.body);
  if (!ext) throw new ApiError(415, 'Файл не похож на изображение JPEG, PNG или WebP');

  const name = `${crypto.randomUUID()}.${ext}`;
  await fs.mkdir(uploadDir(), { recursive: true });
  await fs.writeFile(path.join(uploadDir(), name), req.body);
  const url = `/api/uploads/${name}`;
  res.status(201).location(url).json({ data: { url, size: req.body.length } });
};

const tooLarge = (err, req, res, next) => {
  if (err.type === 'entity.too.large') {
    return next(new ApiError(413, `Файл больше ${MAX_SIZE / 1024 / 1024} МБ`));
  }
  next(err);
};

module.exports = { create, tooLarge, uploadDir, MAX_SIZE, TYPES };
