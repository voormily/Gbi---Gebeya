/**
 * Seller Create / Edit Product Form (`/seller/products/new`, `/seller/products/:id/edit`)
 *
 * Dual-mode form for creating new listings or editing an existing product owned by the seller.
 * Handles inline field validation (title, category, price > 0, whole non-negative stock),
 * product image upload to the `product-images` bucket (`validateImageFile`), fulfillment toggles
 * (campus pickup / seller delivery), and active/inactive visibility status.
 */
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import ErrorBanner from '../../components/common/ErrorBanner.jsx';
import LoadingState from '../../components/common/LoadingState.jsx';
import { listCategories } from '../../services/categoryService.js';
import { createProduct, listSellerProducts, updateProduct } from '../../services/productService.js';
import { uploadProductImage, validateImageFile } from '../../services/storageService.js';
import { ROUTES } from '../../utils/routes.js';

export default function SellerProductFormPage() {
  const { id } = useParams();
  const isEditing = Boolean(id);
  const navigate = useNavigate();

  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});

  const [title, setTitle] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [description, setDescription] = useState('');
  const [price, setPrice] = useState('');
  const [stockQuantity, setStockQuantity] = useState('1');
  const [imageUrl, setImageUrl] = useState('');
  const [imageFileName, setImageFileName] = useState('');
  const [imageError, setImageError] = useState('');
  const [campusPickupAvailable, setCampusPickupAvailable] = useState(true);
  const [sellerDeliveryAvailable, setSellerDeliveryAvailable] = useState(false);
  const [status, setStatus] = useState('active');

  useEffect(() => {
    let active = true;

    async function loadFormData() {
      setLoading(true);
      const { data: catData, error: catErr } = await listCategories();
      if (!active) return;

      if (catErr) {
        setError(catErr.message);
      } else {
        setCategories(catData ?? []);
      }

      if (isEditing) {
        const { data: sellerProds, error: prodErr } = await listSellerProducts();
        if (!active) return;
        if (prodErr) {
          setError(prodErr.message);
        } else {
          const existing = (sellerProds ?? []).find((p) => p.id === id);
          if (!existing) {
            setError('Product not found in your seller listings.');
          } else {
            setTitle(existing.title || '');
            setCategoryId(existing.category_id || '');
            setDescription(existing.description || '');
            setPrice(String(existing.price ?? ''));
            setStockQuantity(String(existing.stock_quantity ?? 0));
            setImageUrl(existing.image_url || '');
            setCampusPickupAvailable(Boolean(existing.campus_pickup_available));
            setSellerDeliveryAvailable(Boolean(existing.seller_delivery_available));
            setStatus(existing.status === 'inactive' ? 'inactive' : 'active');
          }
        }
      }

      setLoading(false);
    }

    loadFormData();
    return () => {
      active = false;
    };
  }, [id, isEditing]);

  async function handleImageUpload(event) {
    const file = event.target.files?.[0];
    if (!file) return;

    const validationError = validateImageFile(file);
    if (validationError) {
      setImageError(validationError);
      setError(validationError);
      event.target.value = '';
      return;
    }

    setError('');
    setImageError('');
    setUploading(true);
    const { data, error: uploadError } = await uploadProductImage(file, id || 'draft');
    setUploading(false);
    event.target.value = '';

    if (uploadError) {
      setImageError(uploadError.message);
      setError(uploadError.message);
      return;
    }

    setImageFileName(file.name);
    setImageUrl(data?.publicUrl || '');
  }

  function handleRemoveImage() {
    setImageUrl('');
    setImageFileName('');
    setImageError('');
  }

  function validateForm() {
    const errs = {};
    const cleanTitle = title.trim();
    if (cleanTitle.length < 2) {
      errs.title = 'Product title must be at least 2 characters.';
    }
    if (!categoryId) {
      errs.category_id = 'Please select a category.';
    }
    const parsedPrice = Number(price);
    if (price === '' || !Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      errs.price = 'Price must be greater than 0.';
    }
    const parsedStock = Number(stockQuantity);
    if (stockQuantity === '' || !Number.isInteger(parsedStock) || parsedStock < 0) {
      errs.stock_quantity = 'Stock quantity must be a non-negative whole number.';
    }
    return errs;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    const validationErrors = validateForm();
    if (Object.keys(validationErrors).length > 0) {
      setFieldErrors(validationErrors);
      return;
    }

    setFieldErrors({});
    setSaving(true);

    const payload = {
      title,
      category_id: categoryId,
      description,
      price: Number(price),
      stock_quantity: Number(stockQuantity),
      image_url: imageUrl || null,
      campus_pickup_available: campusPickupAvailable,
      seller_delivery_available: sellerDeliveryAvailable,
      status,
    };

    const result = isEditing ? await updateProduct(id, payload) : await createProduct(payload);
    setSaving(false);

    if (result.error) {
      setError(result.error.message);
      return;
    }

    navigate(ROUTES.SELLER_PRODUCTS);
  }

  return (
    <>
      <section className="page-header">
        <div className="container">
          <nav className="breadcrumb" aria-label="Breadcrumb">
            <Link to={ROUTES.SELLER_PRODUCTS}>My Listings</Link>
            <span aria-hidden="true">/</span>
            <span>{isEditing ? 'Edit Product' : 'New Product'}</span>
          </nav>
          <h1>{isEditing ? 'Edit Product Listing' : 'Create Product Listing'}</h1>
          <p>Provide accurate campus pricing, stock quantity, fulfillment options, and image.</p>
        </div>
      </section>

      <section className="page-section container">
        <ErrorBanner message={error} onDismiss={() => setError('')} />

        {loading ? (
          <LoadingState message="Loading product form..." />
        ) : (
          <form
            className="panel form-stack"
            style={{ maxWidth: 720 }}
            onSubmit={handleSubmit}
            noValidate
          >
            <div className="form-field">
              <label htmlFor="prod-title">Product Title</label>
              <input
                id="prod-title"
                type="text"
                required
                minLength={2}
                className={fieldErrors.title ? 'input-invalid' : ''}
                aria-invalid={Boolean(fieldErrors.title)}
                aria-describedby={fieldErrors.title ? 'prod-title-error' : undefined}
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  setFieldErrors((prev) => ({ ...prev, title: undefined }));
                }}
                placeholder="e.g. Calculus 8th Edition Textbook"
              />
              {fieldErrors.title ? (
                <p id="prod-title-error" className="field-error" role="alert">
                  {fieldErrors.title}
                </p>
              ) : null}
            </div>

            <div className="form-grid-2">
              <div className="form-field">
                <label htmlFor="prod-category">Category</label>
                <select
                  id="prod-category"
                  required
                  className={fieldErrors.category_id ? 'input-invalid' : ''}
                  aria-invalid={Boolean(fieldErrors.category_id)}
                  aria-describedby={fieldErrors.category_id ? 'prod-category-error' : undefined}
                  value={categoryId}
                  onChange={(e) => {
                    setCategoryId(e.target.value);
                    setFieldErrors((prev) => ({ ...prev, category_id: undefined }));
                  }}
                >
                  <option value="">Select category</option>
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </select>
                {fieldErrors.category_id ? (
                  <p id="prod-category-error" className="field-error" role="alert">
                    {fieldErrors.category_id}
                  </p>
                ) : null}
              </div>

              <div className="form-field">
                <label htmlFor="prod-status">Listing Status</label>
                <select
                  id="prod-status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                >
                  <option value="active">Active (Visible to buyers)</option>
                  <option value="inactive">Inactive (Hidden)</option>
                </select>
              </div>
            </div>

            <div className="form-grid-2">
              <div className="form-field">
                <label htmlFor="prod-price">Price (ETB)</label>
                <input
                  id="prod-price"
                  type="number"
                  min="0.01"
                  step="0.01"
                  required
                  className={fieldErrors.price ? 'input-invalid' : ''}
                  aria-invalid={Boolean(fieldErrors.price)}
                  aria-describedby={fieldErrors.price ? 'prod-price-error' : undefined}
                  value={price}
                  onChange={(e) => {
                    setPrice(e.target.value);
                    setFieldErrors((prev) => ({ ...prev, price: undefined }));
                  }}
                />
                {fieldErrors.price ? (
                  <p id="prod-price-error" className="field-error" role="alert">
                    {fieldErrors.price}
                  </p>
                ) : null}
              </div>

              <div className="form-field">
                <label htmlFor="prod-stock">Stock Quantity</label>
                <input
                  id="prod-stock"
                  type="number"
                  min="0"
                  step="1"
                  required
                  className={fieldErrors.stock_quantity ? 'input-invalid' : ''}
                  aria-invalid={Boolean(fieldErrors.stock_quantity)}
                  aria-describedby={fieldErrors.stock_quantity ? 'prod-stock-error' : undefined}
                  value={stockQuantity}
                  onChange={(e) => {
                    setStockQuantity(e.target.value);
                    setFieldErrors((prev) => ({ ...prev, stock_quantity: undefined }));
                  }}
                />
                {fieldErrors.stock_quantity ? (
                  <p id="prod-stock-error" className="field-error" role="alert">
                    {fieldErrors.stock_quantity}
                  </p>
                ) : null}
              </div>
            </div>

            <div className="form-field">
              <label htmlFor="prod-desc">Description</label>
              <textarea
                id="prod-desc"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Condition, edition, specs, or pickup notes"
              />
            </div>

            <div className="form-field">
              <label htmlFor="prod-image-file">Product Image</label>
              <label
                htmlFor="prod-image-file"
                className={`enterprise-dropzone${imageError ? ' input-invalid' : ''}`}
                aria-busy={uploading}
              >
                <div className="enterprise-dropzone__content">
                  <span className="material-symbols-outlined" aria-hidden="true">
                    {uploading ? 'hourglass_top' : 'add_photo_alternate'}
                  </span>
                  <div style={{ minWidth: 0 }}>
                    <div className="enterprise-dropzone__title">
                      {uploading
                        ? 'Uploading image...'
                        : imageFileName || (imageUrl ? 'Replace product image' : 'Upload JPEG, PNG, or WebP')}
                    </div>
                    <div className="text-muted" style={{ fontSize: 12 }}>
                      Maximum file size 2 MB
                    </div>
                  </div>
                </div>
                <span className="enterprise-dropzone__btn">
                  {uploading ? 'Uploading...' : imageUrl ? 'Change Image' : 'Choose Image'}
                </span>
                <input
                  id="prod-image-file"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="enterprise-dropzone__input"
                  aria-invalid={Boolean(imageError)}
                  onChange={handleImageUpload}
                  disabled={uploading}
                />
              </label>
              {imageError ? (
                <p className="field-error" role="alert">
                  {imageError}
                </p>
              ) : null}
              {imageUrl ? (
                <div className="image-preview-box">
                  <img src={imageUrl} alt="Product preview" />
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <p style={{ fontSize: 13, fontWeight: 600 }}>Image ready</p>
                    <p className="text-muted" style={{ fontSize: 12, wordBreak: 'break-all' }}>
                      {imageFileName || imageUrl}
                    </p>
                  </div>
                  <button
                    type="button"
                    className="btn btn-sm btn-danger-outline"
                    onClick={handleRemoveImage}
                    disabled={uploading}
                  >
                    Remove
                  </button>
                </div>
              ) : null}
            </div>

            <div className="form-grid-2">
              <label className="checkbox-field">
                <input
                  type="checkbox"
                  checked={campusPickupAvailable}
                  onChange={(e) => setCampusPickupAvailable(e.target.checked)}
                />
                Campus Pickup Available
              </label>

              <label className="checkbox-field">
                <input
                  type="checkbox"
                  checked={sellerDeliveryAvailable}
                  onChange={(e) => setSellerDeliveryAvailable(e.target.checked)}
                />
                Seller Delivery Available
              </label>
            </div>

            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
              <button type="submit" className="btn btn-primary" disabled={saving || uploading}>
                {saving ? 'Saving...' : isEditing ? 'Save Changes' : 'Publish Listing'}
              </button>
              <Link to={ROUTES.SELLER_PRODUCTS} className="btn btn-outline">
                Cancel
              </Link>
            </div>
          </form>
        )}
      </section>
    </>
  );
}
