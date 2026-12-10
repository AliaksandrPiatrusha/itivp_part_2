import { useEffect, useState } from 'react';
import { createColor, deleteColor, fetchColors, getErrorMessage, isCanceled, updateColor } from '../api';
import { useColors } from '../context/colorsContext';

const HEX_RE = /^#[0-9a-f]{6}$/i;
const EMPTY_FORM = { name: '', hex: '#9b9ea6' };

const pluralProducts = n => {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return `${n} товаре`;
  return `${n} товарах`;
};

export default function AdminColorsPage({ notify }) {
  const { apply } = useColors();
  const [state, setState] = useState({ status: 'loading', items: [], error: null });
  const [reloadKey, setReloadKey] = useState(0);
  const [search, setSearch] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    fetchColors(controller.signal)
      .then(items => {
        setState({ status: 'ready', items, error: null });
        apply(items);
      })
      .catch(error => {
        if (!isCanceled(error)) setState({ status: 'error', items: [], error: getErrorMessage(error) });
      });
    return () => controller.abort();
  }, [reloadKey, apply]);

  useEffect(() => {
    const previous = document.title;
    document.title = 'Цвета — MyBasket';
    return () => {
      document.title = previous;
    };
  }, []);

  const reload = () => setReloadKey(k => k + 1);

  const startCreate = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setFormError(null);
  };

  const startEdit = color => {
    setEditingId(color.id);
    setForm({ name: color.name, hex: color.hex });
    setFormError(null);
  };

  const handleSubmit = async e => {
    e.preventDefault();
    const name = form.name.trim().toLowerCase();
    const hex = form.hex.trim().toLowerCase();
    if (!name) return setFormError('Укажите название цвета');
    if (name.length > 30) return setFormError('Название не длиннее 30 символов');
    if (!HEX_RE.test(hex)) return setFormError('Оттенок в формате #rrggbb');
    const editing = state.items.find(c => c.id === editingId);
    if (editing && editing.name !== name && editing.productsCount > 0 &&
      !window.confirm(`Переименовать «${editing.name}» в «${name}»? Название поменяется в ${pluralProducts(editing.productsCount)} и в корзинах покупателей.`)) {
      return undefined;
    }
    setSaving(true);
    setFormError(null);
    try {
      if (editingId) {
        const saved = await updateColor(editingId, { name, hex });
        notify('success', `Цвет «${saved.name}» сохранён`);
      } else {
        const created = await createColor({ name, hex });
        notify('success', `Цвет «${created.name}» добавлен`);
      }
      startCreate();
      reload();
    } catch (err) {
      setFormError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
    return undefined;
  };

  const handleDelete = async color => {
    if (!window.confirm(`Удалить цвет «${color.name}» из справочника?`)) return;
    setDeletingId(color.id);
    try {
      await deleteColor(color.id);
      if (editingId === color.id) startCreate();
      notify('success', `Цвет «${color.name}» удалён`);
      reload();
    } catch (err) {
      notify('error', `Не удалось удалить цвет: ${getErrorMessage(err)}`);
    } finally {
      setDeletingId(null);
    }
  };

  const query = search.trim().toLowerCase();
  const items = state.items.filter(c => !query || c.name.includes(query) || c.hex.includes(query));
  const hexValid = HEX_RE.test(form.hex.trim());

  return (
    <div className="admin-layout">
      <section className="card">
        <div className="list-header">
          <h2>Цвета <span className="muted">{state.status === 'ready' ? state.items.length : ''}</span></h2>
          <button type="button" className="link" onClick={reload}>Обновить</button>
        </div>
        <div className="toolbar">
          <input
            type="search"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Поиск по названию или #rrggbb"
            aria-label="Поиск цветов"
          />
        </div>

        {state.status === 'loading' && <p className="placeholder"><span className="spinner" aria-hidden="true" />Загрузка цветов…</p>}
        {state.status === 'error' && (
          <div className="placeholder placeholder-error" role="alert">
            <span>Не удалось загрузить цвета. {state.error}</span>
            <button type="button" className="btn btn-primary" onClick={reload}>Повторить</button>
          </div>
        )}
        {state.status === 'ready' && items.length === 0 && <p className="placeholder">Цвета не найдены</p>}

        {state.status === 'ready' && items.length > 0 && (
          <div className="table-wrap">
            <table className="admin-table colors-table">
              <thead>
                <tr>
                  <th scope="col">Цвет</th>
                  <th scope="col">Оттенок</th>
                  <th scope="col">Используется</th>
                  <th scope="col"><span className="visually-hidden">Действия</span></th>
                </tr>
              </thead>
              <tbody>
                {items.map(color => (
                  <tr key={color.id} className={editingId === color.id ? 'selected' : ''}>
                    <td>
                      <span className="item-color">
                        <span className="swatch swatch-static" style={{ '--swatch': color.hex }} />
                        <strong>{color.name}</strong>
                      </span>
                    </td>
                    <td><code>{color.hex}</code></td>
                    <td>{color.productsCount ? `в ${pluralProducts(color.productsCount)}` : <span className="muted">нигде</span>}</td>
                    <td>
                      <div className="item-actions">
                        <button type="button" className="btn btn-sm" onClick={() => startEdit(color)}>Изменить</button>
                        <button
                          type="button"
                          className="btn btn-sm btn-danger"
                          onClick={() => handleDelete(color)}
                          disabled={deletingId === color.id || color.productsCount > 0}
                          title={color.productsCount > 0 ? 'Сначала уберите цвет из товаров' : undefined}
                        >
                          Удалить
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <aside className="side-column">
        <form className="card product-form" onSubmit={handleSubmit} noValidate>
          <div className="list-header">
            <h2>{editingId ? 'Изменить цвет' : 'Новый цвет'}</h2>
            {editingId && <button type="button" className="link" onClick={startCreate}>Отмена</button>}
          </div>
          <div className="color-preview">
            <span className="swatch swatch-static" style={{ '--swatch': hexValid ? form.hex : '#ffffff' }} />
            <span>{form.name.trim().toLowerCase() || 'название цвета'}</span>
          </div>
          <label className="field">Название
            <input name="name" value={form.name} onChange={e => setForm(prev => ({ ...prev, name: e.target.value }))} maxLength={30} required />
          </label>
          <div className="form-row">
            <label className="field">Оттенок
              <input
                name="picker"
                type="color"
                value={hexValid ? form.hex.toLowerCase() : '#000000'}
                onChange={e => setForm(prev => ({ ...prev, hex: e.target.value }))}
              />
            </label>
            <label className="field">HEX
              <input name="hex" value={form.hex} onChange={e => setForm(prev => ({ ...prev, hex: e.target.value }))} maxLength={7} aria-invalid={!hexValid} />
            </label>
          </div>
          {editingId && <p className="muted small">При переименовании цвет поменяется во всех товарах и корзинах. В оформленных заказах останется прежнее название.</p>}
          {formError && <p className="error" role="alert">{formError}</p>}
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving && <span className="spinner spinner-sm spinner-inverse" aria-hidden="true" />}
            {editingId ? 'Сохранить' : 'Добавить цвет'}
          </button>
        </form>
      </aside>
    </div>
  );
}
