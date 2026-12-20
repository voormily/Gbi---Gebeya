import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import ConfirmDialog from '../../components/common/ConfirmDialog.jsx';
import EmptyState from '../../components/common/EmptyState.jsx';
import ErrorBanner from '../../components/common/ErrorBanner.jsx';
import LoadingState from '../../components/common/LoadingState.jsx';
import {
  createCategory,
  deleteCategory,
  listCategories,
  updateCategory,
} from '../../services/categoryService.js';
import { ROUTES } from '../../utils/routes.js';
import { searchCategories } from '../../utils/search.js';

export default function AdminCategoriesPage() {
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [reloadTick, setReloadTick] = useState(0);

  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [description, setDescription] = useState('');

  const [editingId, setEditingId] = useState(null);
  const [editName, setEditName] = useState('');
  const [editSlug, setEditSlug] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [pendingDelete, setPendingDelete] = useState(null);

  const filteredCategories = useMemo(
    () => searchCategories(categories, searchQuery),
    [categories, searchQuery]
  );

  useEffect(() => {
    let active = true;

    async function fetchCategories() {
      const { data, error: fetchError } = await listCategories({ includeInactive: true });
      if (!active) return;
      if (fetchError) {
        setError(fetchError.message);
      } else {
        setCategories(data ?? []);
      }
      setLoading(false);
    }

    fetchCategories();
    return () => {
      active = false;
    };
  }, [reloadTick]);

  async function handleCreate(event) {
    event.preventDefault();
    setError('');
    setStatusMessage('');
    setSaving(true);

    const { error: createError } = await createCategory({ name, slug, description });
    setSaving(false);

    if (createError) {
      setError(createError.message);
      return;
    }

    setName('');
    setSlug('');
    setDescription('');
    setStatusMessage('Category created.');
    setReloadTick((t) => t + 1);
  }

  async function handleToggleActive(category) {
    setBusyId(category.id);
    setError('');
    const { error: updateErr } = await updateCategory(category.id, {
      is_active: !category.is_active,
    });
    setBusyId(null);

    if (updateErr) {
      setError(updateErr.message);
      return;
    }

    setReloadTick((t) => t + 1);
  }

  function startEditing(category) {
    setError('');
    setStatusMessage('');
    setEditingId(category.id);
    setEditName(category.name || '');
    setEditSlug(category.slug || '');
    setEditDescription(category.description || '');
  }

  function cancelEditing() {
    setEditingId(null);
    setEditName('');
    setEditSlug('');
    setEditDescription('');
  }

  async function handleSaveEdit(event, categoryId) {
    event.preventDefault();
    setBusyId(categoryId);
    setError('');
    setStatusMessage('');

    const { error: updateErr } = await updateCategory(categoryId, {
      name: editName,
      slug: editSlug || editName,
      description: editDescription,
    });
    setBusyId(null);

    if (updateErr) {
      setError(updateErr.message);
      return;
    }

    cancelEditing();
    setStatusMessage('Category updated.');
    setReloadTick((t) => t + 1);
  }

  async function handleConfirmDelete() {
    if (!pendingDelete) return;
    const category = pendingDelete;
    setBusyId(category.id);
    setError('');
    const { error: delError } = await deleteCategory(category.id);
    setBusyId(null);
    setPendingDelete(null);

    if (delError) {
      setError(delError.message);
      return;
    }

    setStatusMessage(`Deleted category "${category.name}".`);
    setReloadTick((t) => t + 1);
  }

  return (
    <>
      <section className="page-header">
        <div className="container">
          <nav className="breadcrumb" aria-label="Breadcrumb">
            <Link to={ROUTES.ADMIN}>Admin Dashboard</Link>
            <span aria-hidden="true">/</span>
            <span>Category Management</span>
          </nav>
          <h1>Category Management</h1>
          <p>Create, activate, or deactivate marketplace product categories.</p>
        </div>
      </section>

      <section className="page-section container">
        <ErrorBanner message={error} onDismiss={() => setError('')} />
        {statusMessage ? (
          <div className="form-status success" role="status">
            {statusMessage}
          </div>
        ) : null}

        <div className="two-col-layout">
          <div>
            <div className="category-search-bar">
              <div className="category-search-input-wrap">
                <span className="material-symbols-rounded" aria-hidden="true">
                  search
                </span>
                <label htmlFor="admin-category-search" className="visually-hidden">
                  Search categories
                </label>
                <input
                  id="admin-category-search"
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search categories by name, slug, or description..."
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
              {!loading && categories.length > 0 ? (
                <span className="results-count">
                  {filteredCategories.length} of {categories.length}
                </span>
              ) : null}
            </div>

            {loading ? (
              <LoadingState message="Loading categories..." />
            ) : categories.length === 0 ? (
              <EmptyState
                icon="category"
                title="No categories yet"
                description="Create the first marketplace category using the form."
              />
            ) : filteredCategories.length === 0 ? (
              <EmptyState
                icon="search_off"
                title="No matching categories"
                description={`No categories matched "${searchQuery.trim()}". Try another keyword.`}
              />
            ) : (
              <div className="manage-list">
                {filteredCategories.map((cat) => (
                  <article key={cat.id} className="manage-row">
                    {editingId === cat.id ? (
                      <form
                        className="manage-row__edit-form"
                        onSubmit={(e) => handleSaveEdit(e, cat.id)}
                      >
                        <div className="form-grid-2">
                          <div className="form-field">
                            <label htmlFor={`edit-cat-name-${cat.id}`}>Category Name</label>
                            <input
                              id={`edit-cat-name-${cat.id}`}
                              type="text"
                              required
                              minLength={2}
                              value={editName}
                              onChange={(e) => setEditName(e.target.value)}
                            />
                          </div>
                          <div className="form-field">
                            <label htmlFor={`edit-cat-slug-${cat.id}`}>Slug</label>
                            <input
                              id={`edit-cat-slug-${cat.id}`}
                              type="text"
                              value={editSlug}
                              onChange={(e) => setEditSlug(e.target.value)}
                            />
                          </div>
                        </div>
                        <div className="form-field">
                          <label htmlFor={`edit-cat-desc-${cat.id}`}>Description</label>
                          <input
                            id={`edit-cat-desc-${cat.id}`}
                            type="text"
                            value={editDescription}
                            onChange={(e) => setEditDescription(e.target.value)}
                          />
                        </div>
                        <div className="manage-row__actions">
                          <button
                            type="submit"
                            className="btn btn-sm btn-primary"
                            disabled={busyId === cat.id}
                          >
                            {busyId === cat.id ? 'Saving...' : 'Save'}
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm btn-outline"
                            onClick={cancelEditing}
                            disabled={busyId === cat.id}
                          >
                            Cancel
                          </button>
                        </div>
                      </form>
                    ) : (
                      <>
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                            <h2 style={{ fontSize: 16 }}>{cat.name}</h2>
                            <span
                              className={`status-pill ${cat.is_active ? 'status-pill--active' : 'status-pill--inactive'}`}
                            >
                              {cat.is_active ? 'Active' : 'Inactive'}
                            </span>
                          </div>
                          <p className="text-muted" style={{ fontSize: 13 }}>
                            Slug: <code>{cat.slug}</code>
                            {cat.description ? ` · ${cat.description}` : ''}
                          </p>
                        </div>

                        <div className="manage-row__actions">
                          <button
                            type="button"
                            className="btn btn-sm btn-outline"
                            disabled={busyId === cat.id}
                            onClick={() => startEditing(cat)}
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm btn-outline"
                            disabled={busyId === cat.id}
                            onClick={() => handleToggleActive(cat)}
                          >
                            {cat.is_active ? 'Deactivate' : 'Activate'}
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm btn-danger-outline"
                            disabled={busyId === cat.id}
                            onClick={() => setPendingDelete(cat)}
                          >
                            Delete
                          </button>
                        </div>
                      </>
                    )}
                  </article>
                ))}
              </div>
            )}
          </div>

          <form className="panel form-stack" onSubmit={handleCreate}>
            <h2>Add New Category</h2>

            <div className="form-field">
              <label htmlFor="cat-name">Category Name</label>
              <input
                id="cat-name"
                type="text"
                required
                minLength={2}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Lab Equipment"
              />
            </div>

            <div className="form-field">
              <label htmlFor="cat-slug">Slug (optional)</label>
              <input
                id="cat-slug"
                type="text"
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                placeholder="lab-equipment"
              />
            </div>

            <div className="form-field">
              <label htmlFor="cat-desc">Description</label>
              <textarea
                id="cat-desc"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Short category summary"
              />
            </div>

            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Creating...' : 'Create Category'}
            </button>
          </form>
        </div>
      </section>

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Delete category?"
        message={
          pendingDelete
            ? `Are you sure you want to delete "${pendingDelete.name}"? This action cannot be undone.`
            : ''
        }
        confirmLabel="Delete Category"
        busy={Boolean(pendingDelete && busyId === pendingDelete.id)}
        onConfirm={handleConfirmDelete}
        onCancel={() => setPendingDelete(null)}
      />
    </>
  );
}
