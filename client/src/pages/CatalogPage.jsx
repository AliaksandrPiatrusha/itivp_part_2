import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { fetchProducts, getErrorMessage, isCanceled } from '../api';
import Icon from '../components/Icon';
import ProductCard from '../components/ProductCard';
import { CATEGORIES, SIZES, SORT_OPTIONS, categoryLabel, pluralProducts } from '../data/catalog';
import { PALETTE, colorHex } from '../data/colors';
import useDebounce from '../hooks/useDebounce';
import { useSocketEvent } from '../realtime/context';

const PAGE_SIZE = 12;
const FILTER_KEYS = ['search', 'category', 'color', 'size', 'minPrice', 'maxPrice'];

const applyChanges = (prev, changes) => {
  const next = new URLSearchParams(prev);
  for (const [key, value] of Object.entries(changes)) {
    if (value === '' || value === null || value === undefined || (key === 'sort' && value === 'popular')) next.delete(key);
    else next.set(key, value);
  }
  return next;
};

const readFilters = params => ({
  search: params.get('search') ?? '',
  category: params.get('category') ?? '',
  color: params.get('color') ?? '',
  size: params.get('size') ?? '',
  minPrice: params.get('minPrice') ?? '',
  maxPrice: params.get('maxPrice') ?? '',
  sort: params.get('sort') ?? 'popular'
});

function PriceFilter({ minPrice, maxPrice, onApply }) {
  const [draft, setDraft] = useState({ min: minPrice, max: maxPrice });
  const [synced, setSynced] = useState({ minPrice, maxPrice });
  if (synced.minPrice !== minPrice || synced.maxPrice !== maxPrice) {
    setSynced({ minPrice, maxPrice });
    setDraft({ min: minPrice, max: maxPrice });
  }

  const min = Number(draft.min);
  const max = Number(draft.max);
  const error = draft.min !== '' && draft.max !== '' && min > max ? 'Цена «от» больше цены «до»' : null;

  const apply = e => {
    e.preventDefault();
    if (!error) onApply(draft.min, draft.max);
  };

  return (
    <form className="price-filter" onSubmit={apply}>
      <div className="price-inputs">
        <input
          type="number"
          min="0"
          step="1"
          inputMode="decimal"
          placeholder="от"
          aria-label="Цена от"
          value={draft.min}
          onChange={e => setDraft(prev => ({ ...prev, min: e.target.value }))}
        />
        <span aria-hidden="true">—</span>
        <input
          type="number"
          min="0"
          step="1"
          inputMode="decimal"
          placeholder="до"
          aria-label="Цена до"
          value={draft.max}
          onChange={e => setDraft(prev => ({ ...prev, max: e.target.value }))}
        />
      </div>
      {error && <p className="error">{error}</p>}
      <button type="submit" className="btn btn-sm" disabled={Boolean(error)}>Применить</button>
    </form>
  );
}

export default function CatalogPage() {
  const [params, setParams] = useSearchParams();
  const filters = readFilters(params);
  const [searchDraft, setSearchDraft] = useState(filters.search);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [result, setResult] = useState({ key: null, products: [], total: 0, error: null });
  const [more, setMore] = useState({ key: null, loading: false, error: null });
  const moreControllerRef = useRef(null);

  const updateParams = changes => setParams(prev => applyChanges(prev, changes), { replace: true });

  const debouncedSearch = useDebounce(searchDraft.trim(), 400);
  const [syncedSearch, setSyncedSearch] = useState(filters.search);
  if (syncedSearch !== filters.search) {
    setSyncedSearch(filters.search);
    if (filters.search !== debouncedSearch) setSearchDraft(filters.search);
  }

  const appliedSearchRef = useRef(debouncedSearch);
  useEffect(() => {
    if (appliedSearchRef.current === debouncedSearch) return;
    appliedSearchRef.current = debouncedSearch;
    setParams(prev => applyChanges(prev, { search: debouncedSearch }), { replace: true });
  }, [debouncedSearch, setParams]);

  const queryString = params.toString();
  const requestKey = `${queryString}|${reloadKey}`;

  useEffect(() => {
    const controller = new AbortController();
    const key = `${queryString}|${reloadKey}`;
    fetchProducts({ ...readFilters(new URLSearchParams(queryString)), limit: PAGE_SIZE, offset: 0 }, controller.signal)
      .then(({ items, total }) => setResult({ key, products: items, total, error: null }))
      .catch(err => {
        if (!isCanceled(err)) setResult({ key, products: [], total: 0, error: getErrorMessage(err) });
      });
    return () => {
      controller.abort();
      moreControllerRef.current?.abort();
    };
  }, [queryString, reloadKey]);

  useEffect(() => {
    const previous = document.title;
    document.title = `${filters.category ? categoryLabel(filters.category) : 'Каталог'} — MyBasket`;
    return () => {
      document.title = previous;
    };
  }, [filters.category]);

  useSocketEvent('products:stock', stocks => {
    const byId = new Map(stocks.map(s => [s.id, s.stock]));
    setResult(prev => ({
      ...prev,
      products: prev.products.map(p => (byId.has(p.id) ? { ...p, stock: byId.get(p.id) } : p))
    }));
  });

  const isLoading = result.key !== requestKey;
  const { products, total, error: loadError } = result;
  const isLoadingMore = more.key === requestKey && more.loading;
  const moreError = more.key === requestKey ? more.error : null;
  const hasMore = !isLoading && products.length < total;

  const loadMore = () => {
    const key = requestKey;
    const controller = new AbortController();
    moreControllerRef.current = controller;
    setMore({ key, loading: true, error: null });
    fetchProducts({ ...filters, limit: PAGE_SIZE, offset: products.length }, controller.signal)
      .then(({ items, total: newTotal }) => {
        setResult(prev => {
          if (prev.key !== key) return prev;
          const known = new Set(prev.products.map(p => p.id));
          return { ...prev, products: [...prev.products, ...items.filter(p => !known.has(p.id))], total: newTotal };
        });
        setMore({ key, loading: false, error: null });
      })
      .catch(err => {
        if (!isCanceled(err)) setMore({ key, loading: false, error: getErrorMessage(err) });
      });
  };

  const activeFilters = FILTER_KEYS.filter(key => key !== 'search' && filters[key]).length;

  const resetFilters = () => {
    setSearchDraft('');
    setParams(filters.sort === 'popular' ? {} : { sort: filters.sort }, { replace: true });
  };

  const toggle = (key, value) => updateParams({ [key]: filters[key] === value ? '' : value });

  const chips = [
    filters.search && { key: 'search', label: `«${filters.search}»`, clear: () => { setSearchDraft(''); updateParams({ search: '' }); } },
    filters.category && { key: 'category', label: categoryLabel(filters.category) },
    filters.color && { key: 'color', label: filters.color },
    filters.size && { key: 'size', label: `Размер ${filters.size}` },
    (filters.minPrice || filters.maxPrice) && {
      key: 'price',
      label: `Цена ${filters.minPrice ? `от ${filters.minPrice}` : ''} ${filters.maxPrice ? `до ${filters.maxPrice}` : ''} BYN`,
      clear: () => updateParams({ minPrice: '', maxPrice: '' })
    }
  ].filter(Boolean);

  let content;
  if (loadError && !isLoading) {
    content = (
      <div className="placeholder placeholder-error" role="alert">
        <span>{loadError}</span>
        <button type="button" className="btn" onClick={() => setReloadKey(k => k + 1)}>Повторить</button>
      </div>
    );
  } else if (products.length === 0 && isLoading) {
    content = (
      <div className="product-grid" aria-busy="true">
        {Array.from({ length: 8 }, (_, i) => <div key={i} className="product-card skeleton" />)}
      </div>
    );
  } else if (products.length === 0) {
    content = (
      <div className="empty-state">
        <Icon name="search" size={40} />
        <h3>Ничего не нашлось</h3>
        <p className="muted">Попробуйте изменить запрос или сбросить фильтры</p>
        <button type="button" className="btn btn-primary" onClick={resetFilters}>Сбросить фильтры</button>
      </div>
    );
  } else {
    content = (
      <div className={`product-grid ${isLoading ? 'is-loading' : ''}`} aria-busy={isLoading}>
        {products.map(p => <ProductCard key={`${p.id}-${filters.color}`} product={p} preferColor={filters.color} />)}
      </div>
    );
  }

  return (
    <div className="catalog-page">
      <div className="catalog-head">
        <div>
          <h2 className="page-title">{filters.category ? categoryLabel(filters.category) : 'Каталог одежды'}</h2>
          <span className="muted" aria-live="polite">{isLoading ? 'Загрузка…' : loadError ? '' : pluralProducts(total)}</span>
        </div>
        <label className="search-box">
          <Icon name="search" size={20} />
          <input
            type="search"
            value={searchDraft}
            onChange={e => setSearchDraft(e.target.value)}
            placeholder="Искать по названию, описанию или цвету"
            aria-label="Поиск в каталоге"
          />
        </label>
      </div>

      <div className="category-tabs" role="tablist" aria-label="Категории">
        <button type="button" role="tab" aria-selected={!filters.category} className={`tab ${!filters.category ? 'active' : ''}`} onClick={() => updateParams({ category: '' })}>
          Все товары
        </button>
        {CATEGORIES.map(c => (
          <button
            key={c.value}
            type="button"
            role="tab"
            aria-selected={filters.category === c.value}
            className={`tab ${filters.category === c.value ? 'active' : ''}`}
            onClick={() => updateParams({ category: c.value })}
          >
            {c.label}
          </button>
        ))}
      </div>

      <div className="catalog-layout">
        <aside className={`filters card ${filtersOpen ? 'open' : ''}`} aria-label="Фильтры">
          <div className="filters-head">
            <h3>Фильтры</h3>
            {activeFilters > 0 && <button type="button" className="link" onClick={resetFilters}>Сбросить</button>}
          </div>

          <section className="filter-group">
            <h4>Цена, BYN</h4>
            <PriceFilter
              minPrice={filters.minPrice}
              maxPrice={filters.maxPrice}
              onApply={(minPrice, maxPrice) => updateParams({ minPrice, maxPrice })}
            />
          </section>

          <section className="filter-group">
            <h4>Цвет</h4>
            <ul className="color-filter">
              {PALETTE.map(color => (
                <li key={color}>
                  <button
                    type="button"
                    className={`color-option ${filters.color === color ? 'active' : ''}`}
                    aria-pressed={filters.color === color}
                    onClick={() => toggle('color', color)}
                  >
                    <span className="swatch swatch-static" style={{ '--swatch': colorHex(color) }} />
                    {color}
                  </button>
                </li>
              ))}
            </ul>
          </section>

          <section className="filter-group">
            <h4>Размер</h4>
            <div className="chips">
              {SIZES.map(s => (
                <button
                  key={s}
                  type="button"
                  className={`chip ${filters.size === s ? 'active' : ''}`}
                  aria-pressed={filters.size === s}
                  onClick={() => toggle('size', s)}
                >
                  {s}
                </button>
              ))}
            </div>
          </section>
        </aside>

        <section className="catalog-main">
          <div className="sort-bar">
            <button type="button" className="btn btn-sm filters-toggle" onClick={() => setFiltersOpen(o => !o)} aria-expanded={filtersOpen}>
              <Icon name="filter" size={18} /> Фильтры{activeFilters > 0 ? ` · ${activeFilters}` : ''}
            </button>
            <div className="sort-tabs" role="radiogroup" aria-label="Сортировка">
              {SORT_OPTIONS.map(o => (
                <button
                  key={o.value}
                  type="button"
                  role="radio"
                  aria-checked={filters.sort === o.value}
                  className={`sort-tab ${filters.sort === o.value ? 'active' : ''}`}
                  onClick={() => updateParams({ sort: o.value })}
                >
                  {o.label}
                </button>
              ))}
            </div>
          </div>

          {chips.length > 0 && (
            <div className="active-chips">
              {chips.map(c => (
                <button key={c.key} type="button" className="chip active" onClick={c.clear ?? (() => updateParams({ [c.key]: '' }))}>
                  {c.label} <span aria-hidden="true">×</span>
                </button>
              ))}
            </div>
          )}

          {content}

          {(hasMore || moreError) && !loadError && (
            <div className="load-more">
              {moreError && <span className="error">{moreError}</span>}
              <button type="button" className="btn btn-wide" onClick={loadMore} disabled={isLoadingMore}>
                {isLoadingMore && <span className="spinner spinner-sm" aria-hidden="true" />}
                {isLoadingMore ? 'Загрузка…' : moreError ? 'Повторить' : `Показать ещё (${total - products.length})`}
              </button>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
