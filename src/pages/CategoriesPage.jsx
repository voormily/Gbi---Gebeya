/**
 * Categories Directory Page (`/categories`)
 *
 * Displays all top-level categories as collapsed accordions (canonical order via `sortTopLevelCategories`)
 * with live multi-token search (`searchCategories`). Expanding a parent reveals its subcategories with
 * verified images (`getOwnCategoryImage`/`resolveCategoryImage`) or Material Symbols icon fallbacks.
 */
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import EmptyState from '../components/common/EmptyState.jsx';
import ErrorBanner from '../components/common/ErrorBanner.jsx';
import LoadingState from '../components/common/LoadingState.jsx';
import { listCategories } from '../services/categoryService.js';
import {
  NEUTRAL_CATEGORY_PLACEHOLDER,
  getCategoryIcon,
  getOwnCategoryImage,
  resolveCategoryImage,
  sortTopLevelCategories,
} from '../utils/categoryImages.js';
import { ROUTES } from '../utils/routes.js';
import { searchCategories } from '../utils/search.js';

export default function CategoriesPage() {
  const [categories, setCategories] = useState([]);
  const [expandedIds, setExpandedIds] = useState(() => new Set());
  const [brokenImages, setBrokenImages] = useState(() => new Set());
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;

    async function loadCategories() {
      setLoading(true);
      setError('');
      const { data, error: fetchError } = await listCategories();
      if (!active) return;

      if (fetchError) {
        setError(fetchError.message);
        setCategories([]);
      } else {
        setCategories(data ?? []);
      }
      setLoading(false);
    }

    loadCategories();
    return () => {
      active = false;
    };
  }, []);

  const sections = useMemo(() => {
    const childrenByParent = new Map();

    for (const cat of categories) {
      if (!cat.parent_id) continue;
      if (!childrenByParent.has(cat.parent_id)) {
        childrenByParent.set(cat.parent_id, []);
      }
      childrenByParent.get(cat.parent_id).push(cat);
    }

    const topLevel = sortTopLevelCategories(categories.filter((cat) => !cat.parent_id));
    return topLevel.map((parent) => ({
      parent,
      subcategories: [...(childrenByParent.get(parent.id) ?? [])].sort((a, b) =>
        String(a.name || '').localeCompare(String(b.name || ''))
      ),
    }));
  }, [categories]);

  function toggleSection(id) {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }

  function expandAll() {
    setExpandedIds(new Set(sections.map((s) => s.parent.id)));
  }

  function collapseAll() {
    setExpandedIds(new Set());
  }

  function markImageBroken(id) {
    setBrokenImages((prev) => {
      if (prev.has(id)) return prev;
      const next = new Set(prev);
      next.add(id);
      return next;
    });
  }

  const filteredSections = useMemo(() => {
    const trimmed = searchQuery.trim();
    if (!trimmed) return sections;

    return sections
      .map(({ parent, subcategories }) => {
        const parentMatches = searchCategories([parent], trimmed).length > 0;
        const matchingSubcategories = searchCategories(subcategories, trimmed);
        if (!parentMatches && matchingSubcategories.length === 0) return null;
        return {
          parent,
          subcategories: parentMatches && matchingSubcategories.length === 0 ? subcategories : matchingSubcategories,
          autoExpand: matchingSubcategories.length > 0,
        };
      })
      .filter(Boolean);
  }, [sections, searchQuery]);

  const allExpanded = filteredSections.length > 0 && expandedIds.size === filteredSections.length;

  return (
    <>
      <section className="page-header">
        <div className="container">
          <nav className="breadcrumb" aria-label="Breadcrumb">
            <Link to={ROUTES.HOME}>Home</Link>
            <span aria-hidden="true">/</span>
            <span>Categories</span>
          </nav>
          <h1>All Categories</h1>
          <p>Tap any of the five main categories to explore its subcategories.</p>
        </div>
      </section>

      <section className="page-section container">
        <ErrorBanner message={error} onDismiss={() => setError('')} />

        {loading ? (
          <LoadingState message="Loading campus categories..." />
        ) : sections.length === 0 ? (
          <EmptyState
            icon="category"
            title="No categories available yet"
            description="Categories created by campus administrators will appear here."
            actionLabel="Browse Marketplace"
            actionTo={ROUTES.PRODUCTS}
          />
        ) : (
          <>
            <div className="category-search-bar">
              <div className="category-search-input-wrap">
                <span className="material-symbols-rounded" aria-hidden="true">
                  search
                </span>
                <label htmlFor="public-category-search" className="visually-hidden">
                  Search categories
                </label>
                <input
                  id="public-category-search"
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search categories and subcategories..."
                />
                {searchQuery ? (
                  <button
                    type="button"
                    className="category-search-clear"
                    aria-label="Clear category search"
                    onClick={() => setSearchQuery('')}
                  >
                    <span className="material-symbols-rounded" aria-hidden="true">
                      close
                    </span>
                  </button>
                ) : null}
              </div>
            </div>

            {filteredSections.length === 0 ? (
              <EmptyState
                icon="search_off"
                title="No matching categories"
                description={`No categories matched "${searchQuery.trim()}". Try another keyword.`}
              />
            ) : (
              <>
                <div className="category-directory-toolbar">
                  <span className="results-count">{filteredSections.length} main categories</span>
                  <button
                    type="button"
                    className="btn btn-sm btn-outline"
                    onClick={allExpanded ? collapseAll : expandAll}
                  >
                    {allExpanded ? 'Collapse All' : 'Expand All'}
                  </button>
                </div>

                <div className="grouped-categories">
                  {filteredSections.map(({ parent, subcategories, autoExpand }) => {
                    const isOpen = Boolean(searchQuery.trim() && autoExpand) || expandedIds.has(parent.id);
                    const panelId = `cat-panel-${parent.slug}`;
                    const parentUrl = `${ROUTES.PRODUCTS}?category=${encodeURIComponent(parent.id)}`;

                return (
                  <section
                    key={parent.id}
                    className={`category-accordion ${isOpen ? 'is-open' : ''}`}
                    aria-labelledby={`cat-heading-${parent.slug}`}
                  >
                    <div className="category-accordion-header">
                      <button
                        type="button"
                        className="category-accordion-trigger"
                        aria-expanded={isOpen}
                        aria-controls={panelId}
                        onClick={() => toggleSection(parent.id)}
                      >
                        <div className="category-accordion-thumb">
                          <img
                            src={resolveCategoryImage(parent)}
                            alt=""
                            loading="lazy"
                            onError={(e) => {
                              e.currentTarget.onerror = null;
                              e.currentTarget.src = NEUTRAL_CATEGORY_PLACEHOLDER;
                            }}
                          />
                        </div>

                        <div className="category-accordion-meta">
                          <h2 id={`cat-heading-${parent.slug}`}>{parent.name}</h2>
                          {parent.description ? (
                            <p className="category-accordion-desc">{parent.description}</p>
                          ) : null}
                          <span className="category-accordion-count">
                            {subcategories.length}{' '}
                            {subcategories.length === 1 ? 'subcategory' : 'subcategories'}
                          </span>
                        </div>

                        <span
                          className="material-symbols-rounded category-accordion-chevron"
                          aria-hidden="true"
                        >
                          {isOpen ? 'expand_less' : 'expand_more'}
                        </span>
                      </button>
                    </div>

                    {isOpen ? (
                      <div id={panelId} className="category-accordion-panel">
                        <div className="category-panel-actions">
                          <Link to={parentUrl} className="btn btn-sm btn-primary">
                            Browse all {parent.name}
                            <span className="material-symbols-rounded" aria-hidden="true">
                              arrow_forward
                            </span>
                          </Link>
                        </div>

                        {subcategories.length > 0 ? (
                          <div className="subcategory-chip-grid">
                            {subcategories.map((sub) => {
                              const ownImg = brokenImages.has(sub.id)
                                ? null
                                : getOwnCategoryImage(sub);

                              return (
                                <Link
                                  key={sub.id}
                                  to={`${ROUTES.PRODUCTS}?category=${encodeURIComponent(sub.id)}`}
                                  className="subcategory-row-link"
                                >
                                  {ownImg ? (
                                    <span className="subcategory-row-media">
                                      <img
                                        src={ownImg}
                                        alt=""
                                        loading="lazy"
                                        onError={() => markImageBroken(sub.id)}
                                      />
                                    </span>
                                  ) : (
                                    <span
                                      className="subcategory-row-icon"
                                      aria-hidden="true"
                                    >
                                      <span className="material-symbols-rounded">
                                        {getCategoryIcon(sub)}
                                      </span>
                                    </span>
                                  )}
                                  <span className="subcategory-row-label">{sub.name}</span>
                                  <span
                                    className="material-symbols-rounded subcategory-row-arrow"
                                    aria-hidden="true"
                                  >
                                    chevron_right
                                  </span>
                                </Link>
                              );
                            })}
                          </div>
                        ) : (
                          <p className="category-section-empty">
                            No subcategories yet.{' '}
                            <Link to={parentUrl}>View {parent.name} listings</Link>.
                          </p>
                        )}
                      </div>
                    ) : null}
                  </section>
                );
              })}
            </div>
              </>
            )}
          </>
        )}
      </section>
    </>
  );
}
