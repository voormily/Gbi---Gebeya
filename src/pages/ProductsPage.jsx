/**
 * Marketplace Catalog Page (`/products`)
 *
 * Filterable, sortable, paginated product browser (`PAGE_SIZE = 24` with "Load More Products").
 * Syncs `category`, `search`, and `sort` with URL query params, shows subcategory chips when a
 * parent category is selected (querying across parent + child IDs), and supports min/max price
 * and in-stock-only filters.
 */
import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import EmptyState from '../components/common/EmptyState.jsx';
import ErrorBanner from '../components/common/ErrorBanner.jsx';
import LoadingState from '../components/common/LoadingState.jsx';
import ProductCard from '../components/common/ProductCard.jsx';
import { listCategories } from '../services/categoryService.js';
import { listPublicProductsPage } from '../services/productService.js';
import { sortTopLevelCategories } from '../utils/categoryImages.js';
import { ROUTES } from '../utils/routes.js';

const PAGE_SIZE = 24;

export default function ProductsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [categories, setCategories] = useState([]);
  const [categoriesLoaded, setCategoriesLoaded] = useState(false);
  const [products, setProducts] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loadedQueryKey, setLoadedQueryKey] = useState(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const [statusMessage, setStatusMessage] = useState('');

  const selectedCategory = searchParams.get('category') || '';
  const searchQuery = searchParams.get('search') || '';
  const sort = searchParams.get('sort') || 'newest';
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [inStockOnly, setInStockOnly] = useState(false);

  useEffect(() => {
    listCategories().then(({ data }) => {
      setCategories(data ?? []);
      setCategoriesLoaded(true);
    });
  }, []);

  const {
    topLevelCategories,
    activeParentId,
    activeParent,
    subcategories,
    activeCategoryIds,
  } = useMemo(() => {
    const byId = new Map(categories.map((c) => [c.id, c]));
    const topLevel = sortTopLevelCategories(categories.filter((c) => !c.parent_id));
    const childrenByParent = new Map();

    for (const cat of categories) {
      if (!cat.parent_id) continue;
      if (!childrenByParent.has(cat.parent_id)) {
        childrenByParent.set(cat.parent_id, []);
      }
      childrenByParent.get(cat.parent_id).push(cat);
    }

    const selectedObj = selectedCategory ? byId.get(selectedCategory) ?? null : null;
    const parentId = selectedObj ? selectedObj.parent_id || selectedObj.id : '';
    const parent = parentId ? byId.get(parentId) ?? null : null;
    const subs = parentId ? childrenByParent.get(parentId) ?? [] : [];

    let ids = null;
    if (selectedCategory) {
      if (selectedObj && !selectedObj.parent_id) {
        ids = [selectedObj.id, ...subs.map((s) => s.id)];
      } else {
        ids = [selectedCategory];
      }
    }

    return {
      topLevelCategories: topLevel,
      activeParentId: parentId,
      activeParent: parent,
      subcategories: subs,
      activeCategoryIds: ids,
    };
  }, [categories, selectedCategory]);

  const waitingForCategories = Boolean(selectedCategory && !categoriesLoaded);
  const categoryIdsKey = activeCategoryIds ? activeCategoryIds.join(',') : '';
  const queryKey = JSON.stringify([
    categoryIdsKey,
    searchQuery,
    minPrice,
    maxPrice,
    inStockOnly,
    sort,
  ]);
  const loading = waitingForCategories || loadedQueryKey !== queryKey;

  useEffect(() => {
    if (waitingForCategories) return;

    let active = true;

    async function fetchFirstPage() {
      const ids = categoryIdsKey ? categoryIdsKey.split(',') : null;
      const res = await listPublicProductsPage({
        categoryIds: ids,
        search: searchQuery,
        minPrice: minPrice !== '' ? minPrice : null,
        maxPrice: maxPrice !== '' ? maxPrice : null,
        inStockOnly,
        sort,
        limit: PAGE_SIZE,
        offset: 0,
      });

      if (!active) return;

      if (res.error) {
        setError(res.error.message);
        setProducts([]);
        setTotalCount(0);
      } else {
        setError('');
        const pageItems = res.data?.items ?? [];
        const total = res.data?.totalCount ?? pageItems.length;
        setProducts(pageItems);
        setTotalCount(total);
      }
      setLoadedQueryKey(queryKey);
    }

    fetchFirstPage();
    return () => {
      active = false;
    };
  }, [waitingForCategories, categoryIdsKey, searchQuery, sort, minPrice, maxPrice, inStockOnly, queryKey]);

  async function handleLoadMore() {
    if (loadingMore || products.length >= totalCount) return;
    setLoadingMore(true);
    setError('');
    const ids = categoryIdsKey ? categoryIdsKey.split(',') : null;
    const res = await listPublicProductsPage({
      categoryIds: ids,
      search: searchQuery,
      minPrice: minPrice !== '' ? minPrice : null,
      maxPrice: maxPrice !== '' ? maxPrice : null,
      inStockOnly,
      sort,
      limit: PAGE_SIZE,
      offset: products.length,
    });

    setLoadingMore(false);
    if (res.error) {
      setError(res.error.message);
      return;
    }
    const pageItems = res.data?.items ?? [];
    const total = res.data?.totalCount ?? products.length + pageItems.length;
    setProducts((prev) => [...prev, ...pageItems]);
    setTotalCount(total);
  }

  function updateParam(key, value) {
    const next = new URLSearchParams(searchParams);
    if (value) {
      next.set(key, value);
    } else {
      next.delete(key);
    }
    setSearchParams(next);
  }

  function clearFilters() {
    setMinPrice('');
    setMaxPrice('');
    setInStockOnly(false);
    setSearchParams({});
  }

  function handleCardFeedback({ message, error: cardError }) {
    if (cardError) {
      setError(cardError);
      return;
    }
    setStatusMessage(message || '');
    setTimeout(() => setStatusMessage(''), 3000);
  }

  return (
    <>
      <section className="page-header">
        <div className="container">
          <nav className="breadcrumb" aria-label="Breadcrumb">
            <Link to={ROUTES.HOME}>Home</Link>
            <span aria-hidden="true">/</span>
            <span>Marketplace</span>
          </nav>
          <h1>Campus Marketplace</h1>
          <p>Browse active listings from approved GBI Gebeya student sellers.</p>
        </div>
      </section>

      <section className="page-section container">
        <div className="shop-toolbar">
          <div className="filter-pills" role="group" aria-label="Filter by category">
            <button
              type="button"
              className={`filter-pill ${selectedCategory === '' ? 'active' : ''}`}
              onClick={() => updateParam('category', '')}
            >
              All Categories
            </button>
            {topLevelCategories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                className={`filter-pill ${activeParentId === cat.id ? 'active' : ''}`}
                onClick={() => updateParam('category', cat.id)}
              >
                {cat.name}
              </button>
            ))}
          </div>

          <div className="shop-controls">
            <span className="results-count">
              {totalCount > products.length
                ? `Showing ${products.length} of ${totalCount} item(s)`
                : `${products.length} item(s)`}
            </span>
            <label className="sort-field">
              <span>Sort:</span>
              <select
                className="sort-select"
                value={sort}
                onChange={(e) => updateParam('sort', e.target.value)}
              >
                <option value="newest">Newest</option>
                <option value="price_asc">Price: Low to High</option>
                <option value="price_desc">Price: High to Low</option>
              </select>
            </label>
          </div>
        </div>

        {subcategories.length > 0 ? (
          <div
            className="filter-pills sub-filter-pills"
            role="group"
            aria-label={`Filter ${activeParent?.name || 'category'} subcategories`}
          >
            <button
              type="button"
              className={`filter-pill filter-pill--sub ${selectedCategory === activeParentId ? 'active' : ''}`}
              onClick={() => updateParam('category', activeParentId)}
            >
              All {activeParent?.name}
            </button>
            {subcategories.map((sub) => (
              <button
                key={sub.id}
                type="button"
                className={`filter-pill filter-pill--sub ${selectedCategory === sub.id ? 'active' : ''}`}
                onClick={() => updateParam('category', sub.id)}
              >
                {sub.name}
              </button>
            ))}
          </div>
        ) : null}

        <div className="filter-bar">
          <div className="form-field">
            <label htmlFor="filter-min-price">Min Price (ETB)</label>
            <input
              id="filter-min-price"
              type="number"
              min="0"
              placeholder="0"
              value={minPrice}
              onChange={(e) => setMinPrice(e.target.value)}
            />
          </div>

          <div className="form-field">
            <label htmlFor="filter-max-price">Max Price (ETB)</label>
            <input
              id="filter-max-price"
              type="number"
              min="0"
              placeholder="Any"
              value={maxPrice}
              onChange={(e) => setMaxPrice(e.target.value)}
            />
          </div>

          <label className="checkbox-field">
            <input
              type="checkbox"
              checked={inStockOnly}
              onChange={(e) => setInStockOnly(e.target.checked)}
            />
            In stock only
          </label>

          <button type="button" className="btn btn-sm btn-outline" onClick={clearFilters}>
            Reset Filters
          </button>
        </div>

        <ErrorBanner message={error} onDismiss={() => setError('')} />

        {statusMessage ? (
          <div className="form-status success" role="status">
            {statusMessage}
          </div>
        ) : null}

        {loading ? (
          <LoadingState message="Loading marketplace listings..." />
        ) : products.length === 0 ? (
          <EmptyState
            icon="search_off"
            title="No matching products found"
            description={
              searchQuery
                ? `No active listings matched "${searchQuery}". Try clearing your search or filters.`
                : 'No listings match the selected filters right now.'
            }
            actionLabel="Reset Filters"
            onAction={clearFilters}
          />
        ) : (
          <>
            <div className="product-grid">
              {products.map((product) => (
                <ProductCard key={product.id} product={product} onAdded={handleCardFeedback} />
              ))}
            </div>

            {products.length < totalCount ? (
              <div style={{ display: 'flex', justifyContent: 'center', marginTop: 28 }}>
                <button
                  type="button"
                  className="btn btn-outline"
                  disabled={loadingMore}
                  onClick={handleLoadMore}
                >
                  {loadingMore
                    ? 'Loading more...'
                    : `Load More Products (${totalCount - products.length} remaining)`}
                </button>
              </div>
            ) : null}
          </>
        )}
      </section>
    </>
  );
}
