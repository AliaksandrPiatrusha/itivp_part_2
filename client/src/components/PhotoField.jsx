import { useRef, useState } from 'react';
import { UPLOAD_MAX_SIZE, UPLOAD_TYPES, getErrorMessage, uploadImage } from '../api';
import { IMAGE_URL_RE } from '../data/colors';
import ProductImage from './ProductImage';

export default function PhotoField({ label, value, onChange, category, title, color, compact = false, placeholder }) {
  const inputRef = useRef(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState(null);

  const url = value.trim();
  const valid = !url || IMAGE_URL_RE.test(url);

  const handleFile = async e => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!UPLOAD_TYPES.includes(file.type)) {
      setError('Подойдёт только JPEG, PNG или WebP');
      return;
    }
    if (file.size > UPLOAD_MAX_SIZE) {
      setError(`Файл больше ${UPLOAD_MAX_SIZE / 1024 / 1024} МБ`);
      return;
    }
    setError(null);
    setUploading(true);
    try {
      const { url: uploaded } = await uploadImage(file);
      onChange(uploaded);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className={`photo-field ${compact ? 'photo-field-compact' : ''}`}>
      <div className="photo-field-preview">
        <ProductImage src={valid ? url : ''} category={category} title={title} color={color} />
      </div>
      <div className="photo-field-body">
        <span className="option-label">{label}</span>
        <input
          value={value}
          onChange={e => { setError(null); onChange(e.target.value); }}
          maxLength={500}
          placeholder={placeholder ?? '/products/foto.jpg или https://…'}
          aria-label={`${label}: путь или ссылка`}
          aria-invalid={!valid}
        />
        <div className="photo-field-actions">
          <button type="button" className="btn btn-sm" onClick={() => inputRef.current?.click()} disabled={uploading}>
            {uploading && <span className="spinner spinner-sm" aria-hidden="true" />}
            {uploading ? 'Загрузка…' : 'Загрузить файл'}
          </button>
          {url && <button type="button" className="link small" onClick={() => onChange('')}>Убрать</button>}
          <input ref={inputRef} type="file" accept={UPLOAD_TYPES.join(',')} onChange={handleFile} hidden />
        </div>
        {error && <p className="error small" role="alert">{error}</p>}
      </div>
    </div>
  );
}
