import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { createReview, deleteReview, fetchReviews, getErrorMessage, isCanceled, updateReview } from '../api';
import { useAuth } from '../context/authContext';
import { formatRating, pluralReviews } from '../data/catalog';
import Stars, { StarsInput } from './Stars';

const MAX_COMMENT = 1000;
const dateFormat = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });

const REVIEW_SORTS = {
  new: { label: 'Сначала новые', compare: (a, b) => String(b.createdAt).localeCompare(String(a.createdAt)) },
  high: { label: 'Сначала положительные', compare: (a, b) => b.rating - a.rating },
  low: { label: 'Сначала отрицательные', compare: (a, b) => a.rating - b.rating }
};

const emptySummary = { total: 0, average: null, distribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 } };

const recount = items => {
  const distribution = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  for (const r of items) distribution[r.rating] += 1;
  const total = items.length;
  const average = total ? Math.round((items.reduce((s, r) => s + r.rating, 0) / total) * 10) / 10 : null;
  return { total, average, distribution };
};

function ReviewForm({ initial, busy, onSubmit, onCancel }) {
  const [rating, setRating] = useState(initial?.rating ?? 0);
  const [comment, setComment] = useState(initial?.comment ?? '');
  const [error, setError] = useState(null);

  const handleSubmit = e => {
    e.preventDefault();
    if (rating < 1) {
      setError('Поставьте оценку от 1 до 5 звёзд');
      return;
    }
    if (comment.trim().length > MAX_COMMENT) {
      setError(`Комментарий не длиннее ${MAX_COMMENT} символов`);
      return;
    }
    setError(null);
    onSubmit({ rating, comment: comment.trim() });
  };

  return (
    <form className="review-form" onSubmit={handleSubmit} noValidate>
      <h3>{initial ? 'Изменить отзыв' : 'Оцените товар'}</h3>
      <StarsInput value={rating} onChange={value => { setRating(value); setError(null); }} />
      <textarea
        value={comment}
        onChange={e => setComment(e.target.value)}
        placeholder="Расскажите о посадке, качестве ткани, размере — это поможет другим покупателям"
        aria-label="Текст отзыва"
        rows={4}
        maxLength={MAX_COMMENT}
      />
      <div className="review-form-foot">
        <span className="muted">{comment.length} / {MAX_COMMENT}</span>
        <div className="item-actions">
          {onCancel && <button type="button" className="btn" onClick={onCancel} disabled={busy}>Отмена</button>}
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy && <span className="spinner spinner-sm spinner-inverse" aria-hidden="true" />}
            {initial ? 'Сохранить' : 'Отправить отзыв'}
          </button>
        </div>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
    </form>
  );
}

export default function Reviews({ productId, notify, onSummary }) {
  const { user, isAdmin } = useAuth();
  const [state, setState] = useState({ status: 'loading', items: [], error: null });
  const [reloadKey, setReloadKey] = useState(0);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sort, setSort] = useState('new');

  useEffect(() => {
    const controller = new AbortController();
    fetchReviews(productId, controller.signal)
      .then(({ items }) => setState({ status: 'ready', items, error: null }))
      .catch(error => {
        if (!isCanceled(error)) setState({ status: 'error', items: [], error: getErrorMessage(error) });
      });
    return () => controller.abort();
  }, [productId, reloadKey]);

  const { items } = state;
  const summary = state.status === 'ready' ? recount(items) : emptySummary;

  useEffect(() => {
    if (state.status === 'ready') onSummary(recount(state.items));
  }, [state, onSummary]);

  const own = user ? items.find(r => r.userId === user.id) : null;
  const sorted = [...items].sort(REVIEW_SORTS[sort].compare);

  const save = async data => {
    setBusy(true);
    try {
      if (own) {
        const saved = await updateReview(productId, own.id, data);
        setState(prev => ({ ...prev, items: prev.items.map(r => (r.id === saved.id ? saved : r)) }));
        notify('success', 'Отзыв изменён');
      } else {
        const saved = await createReview(productId, data);
        setState(prev => ({ ...prev, items: [saved, ...prev.items] }));
        notify('success', 'Спасибо! Отзыв опубликован');
      }
      setEditing(false);
    } catch (error) {
      notify('error', `Не удалось сохранить отзыв: ${getErrorMessage(error)}`);
    } finally {
      setBusy(false);
    }
  };

  const remove = async review => {
    const question = review.userId === user?.id ? 'Удалить ваш отзыв?' : `Удалить отзыв пользователя ${review.author}?`;
    if (!window.confirm(question)) return;
    setBusy(true);
    try {
      await deleteReview(productId, review.id);
      setState(prev => ({ ...prev, items: prev.items.filter(r => r.id !== review.id) }));
      setEditing(false);
      notify('success', 'Отзыв удалён');
    } catch (error) {
      notify('error', `Не удалось удалить отзыв: ${getErrorMessage(error)}`);
    } finally {
      setBusy(false);
    }
  };

  let formBlock;
  if (!user) {
    formBlock = (
      <p className="review-login muted">
        <Link to="/login" state={{ from: `/products/${productId}`, message: 'Войдите, чтобы оставить отзыв' }}>Войдите</Link>, чтобы оставить отзыв
      </p>
    );
  } else if (!own || editing) {
    formBlock = (
      <ReviewForm
        key={own ? `edit-${own.id}` : 'new'}
        initial={own}
        busy={busy}
        onSubmit={save}
        onCancel={own ? () => setEditing(false) : null}
      />
    );
  }

  return (
    <section className="reviews card" id="reviews" aria-labelledby="reviews-title">
      <div className="list-header">
        <h2 id="reviews-title">Отзывы <span className="muted">{summary.total || ''}</span></h2>
        {state.status === 'ready' && items.length > 1 && (
          <select value={sort} onChange={e => setSort(e.target.value)} aria-label="Порядок отзывов" className="select-inline">
            {Object.entries(REVIEW_SORTS).map(([key, s]) => <option key={key} value={key}>{s.label}</option>)}
          </select>
        )}
      </div>

      {state.status === 'loading' && <p className="placeholder"><span className="spinner" aria-hidden="true" />Загрузка отзывов…</p>}
      {state.status === 'error' && (
        <div className="placeholder placeholder-error" role="alert">
          <span>Не удалось загрузить отзывы. {state.error}</span>
          <button type="button" className="btn" onClick={() => setReloadKey(k => k + 1)}>Повторить</button>
        </div>
      )}

      {state.status === 'ready' && (
        <div className="reviews-layout">
          <div className="reviews-summary">
            <div className="rating-big">
              <strong>{formatRating(summary.average)}</strong>
              <div>
                <Stars value={summary.average || 0} size={20} />
                <span className="muted">{summary.total ? pluralReviews(summary.total) : 'Пока нет оценок'}</span>
              </div>
            </div>
            <ul className="rating-bars">
              {[5, 4, 3, 2, 1].map(n => {
                const count = summary.distribution[n];
                const percent = summary.total ? Math.round((count / summary.total) * 100) : 0;
                return (
                  <li key={n}>
                    <span>{n} ★</span>
                    <span className="bar"><span style={{ width: `${percent}%` }} /></span>
                    <span className="muted">{count}</span>
                  </li>
                );
              })}
            </ul>
            {formBlock}
          </div>

          <div className="reviews-list">
            {own && !editing && (
              <article className="review review-own">
                <div className="review-head">
                  <span className="avatar" aria-hidden="true">{own.author.slice(0, 1).toUpperCase()}</span>
                  <div>
                    <strong>Ваш отзыв</strong>
                    <span className="muted">{dateFormat.format(new Date(own.updatedAt || own.createdAt))}</span>
                  </div>
                  <Stars value={own.rating} />
                </div>
                {own.comment && <p className="review-text">{own.comment}</p>}
                <div className="item-actions">
                  <button type="button" className="btn btn-sm" onClick={() => setEditing(true)} disabled={busy}>Изменить</button>
                  <button type="button" className="btn btn-sm btn-danger" onClick={() => remove(own)} disabled={busy}>Удалить</button>
                </div>
              </article>
            )}
            {sorted.filter(r => r.id !== own?.id).map(review => (
              <article key={review.id} className="review">
                <div className="review-head">
                  <span className="avatar" aria-hidden="true">{review.author.slice(0, 1).toUpperCase()}</span>
                  <div>
                    <strong>{review.author}</strong>
                    <span className="muted">{dateFormat.format(new Date(review.createdAt))}</span>
                  </div>
                  <Stars value={review.rating} />
                </div>
                {review.comment
                  ? <p className="review-text">{review.comment}</p>
                  : <p className="muted">Покупатель поставил оценку без комментария</p>}
                {isAdmin && (
                  <div className="item-actions">
                    <button type="button" className="btn btn-sm btn-danger" onClick={() => remove(review)} disabled={busy}>Удалить отзыв</button>
                  </div>
                )}
              </article>
            ))}
            {items.length === 0 && (
              <p className="placeholder">Отзывов пока нет. Станьте первым, кто оценит этот товар</p>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
