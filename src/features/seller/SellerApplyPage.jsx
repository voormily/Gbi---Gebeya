/**
 * Merchant Onboarding & Store Profile Page (`/sell`)
 *
 * Handles every stage of the seller lifecycle:
 * - `portalClosed` (`VITE_MERCHANT_PORTAL_CLOSED=true`): shows a closed notice with a Notify Me button.
 * - `none` or rejected + reapplying: full application form with onboarding checklist, locked read-only
 *   verified Work Email, Ethiopian phone validation, inline field errors, and optional verification document upload.
 * - `pending`: "Under Review" status screen.
 * - `rejected`: rejection reason card with "Reapply Now" button.
 * - `approved`: links to Seller Studio plus an editable Store Profile form.
 *
 * Note: Submission calls `apply_for_seller` RPC (requires migrations `013` and `015` in Supabase).
 */
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import ErrorBanner from '../../components/common/ErrorBanner.jsx';
import LoadingState from '../../components/common/LoadingState.jsx';
import {
  getMySellerApplication,
  submitSellerApplication,
  updateSellerStoreProfile,
} from '../../services/sellerService.js';
import { uploadVerificationDocument } from '../../services/storageService.js';
import { SELLER_STATUS } from '../../utils/roles.js';
import { ROUTES } from '../../utils/routes.js';
import {
  normalizeEthiopianPhone,
  validateEmail,
  validateEthiopianPhone,
  validateRequiredText,
} from '../../utils/validation.js';
import { useAuth } from '../auth/useAuth.js';

const MAX_DOC_BYTES = 10 * 1024 * 1024;
const ALLOWED_DOC_TYPES = new Set(['application/pdf', 'image/jpeg', 'image/png']);

function OnboardingChecklist({ status }) {
  const steps = [
    {
      label: 'Create and verify your GBI Gebeya account',
      state: 'done',
    },
    {
      label: 'Submit seller store name, pickup spot & contact details',
      state:
        status === SELLER_STATUS.PENDING || status === SELLER_STATUS.APPROVED
          ? 'done'
          : status === SELLER_STATUS.REJECTED
            ? 'attention'
            : 'current',
    },
    {
      label: 'Administrator reviews and approves your application',
      state:
        status === SELLER_STATUS.APPROVED
          ? 'done'
          : status === SELLER_STATUS.PENDING
            ? 'current'
            : status === SELLER_STATUS.REJECTED
              ? 'attention'
              : 'pending',
    },
    {
      label: 'Publish your first campus product listing',
      state: status === SELLER_STATUS.APPROVED ? 'current' : 'pending',
    },
  ];

  const statusText = {
    done: 'Completed',
    current: 'In progress',
    attention: 'Action needed',
    pending: 'Upcoming',
  };

  return (
    <div className="onboarding-checklist" aria-label="Seller onboarding checklist">
      <h2 className="enterprise-section-title">Onboarding Checklist</h2>
      <ul>
        {steps.map((step) => (
          <li key={step.label} className={`onboarding-step onboarding-step--${step.state}`}>
            <span className="onboarding-step__badge">{statusText[step.state]}</span>
            <span>{step.label}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function SellerApplyPage() {
  const { user, profile, refreshProfile } = useAuth();
  const portalClosed = import.meta.env?.VITE_MERCHANT_PORTAL_CLOSED === 'true';
  const verifiedAccountEmail = String(profile?.email || user?.email || '').trim();

  const [application, setApplication] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [reapplying, setReapplying] = useState(false);
  const [notifyRequested, setNotifyRequested] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [statusMessage, setStatusMessage] = useState('');

  const [storeName, setStoreName] = useState('');
  const [businessType, setBusinessType] = useState('');
  const [primaryCategory, setPrimaryCategory] = useState('');
  const [campusPickupLocation, setCampusPickupLocation] = useState('');
  const [firstName, setFirstName] = useState(() => profile?.full_name?.split(' ')[0] || '');
  const [surname, setSurname] = useState(
    () => profile?.full_name?.split(' ').slice(1).join(' ') || ''
  );
  const [contactPhone, setContactPhone] = useState(() => profile?.phone || '');
  const [businessDescription, setBusinessDescription] = useState('');
  const [docFileName, setDocFileName] = useState('');
  const [docFile, setDocFile] = useState(null);
  const [deliveryAvailable, setDeliveryAvailable] = useState(false);
  const [agreedTerms, setAgreedTerms] = useState(false);

  useEffect(() => {
    let active = true;

    async function loadApplication() {
      const { data, error: fetchError } = await getMySellerApplication();
      if (!active) return;

      if (fetchError) {
        setError(fetchError.message);
      } else if (data) {
        setApplication(data);
        setStoreName(data.store_name || '');
        setCampusPickupLocation(data.campus_pickup_location || '');
        setBusinessDescription(data.bio || '');
        setDeliveryAvailable(Boolean(data.delivery_available));
      }
      setLoading(false);
    }

    loadApplication();
    return () => {
      active = false;
    };
  }, []);

  const sellerStatus = application?.approval_status || profile?.seller_status || SELLER_STATUS.NONE;
  const isApproved = sellerStatus === SELLER_STATUS.APPROVED;

  function handleDocChange(event) {
    const file = event.target.files?.[0];
    if (!file) return;

    if (!ALLOWED_DOC_TYPES.has(file.type)) {
      const msg = 'Identity document must be a PDF, JPG, or PNG file.';
      setError(msg);
      setFieldErrors((prev) => ({ ...prev, docFile: msg }));
      return;
    }
    if (file.size > MAX_DOC_BYTES) {
      const msg = 'Identity document must be 10 MB or smaller.';
      setError(msg);
      setFieldErrors((prev) => ({ ...prev, docFile: msg }));
      return;
    }

    setError('');
    setFieldErrors((prev) => ({ ...prev, docFile: '' }));
    setDocFileName(file.name);
    setDocFile(file);
  }

  function clearFieldError(field) {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  }

  function validateSingleField(field, value) {
    switch (field) {
      case 'storeName':
        return validateRequiredText(value, 'Business / Store Name', 2);
      case 'businessType':
        return value ? null : 'Please select a business type.';
      case 'primaryCategory':
        return value ? null : 'Please select a primary category.';
      case 'campusPickupLocation':
        return validateRequiredText(value, 'Campus pickup location', 2);
      case 'firstName':
        return validateRequiredText(value, 'First name', 1);
      case 'surname':
        return validateRequiredText(value, 'Surname', 1);
      case 'contactEmail':
        return validateEmail(value);
      case 'contactPhone':
        return validateEthiopianPhone(value, { required: true });
      case 'businessDescription':
        return validateRequiredText(value, 'Business description', 5);
      case 'agreedTerms':
        return value
          ? null
          : 'Please confirm that your details are accurate and agree to the Merchant Terms.';
      default:
        return null;
    }
  }

  function handleFieldBlur(field, value) {
    const err = validateSingleField(field, value);
    setFieldErrors((prev) => {
      if (!err && !prev[field]) return prev;
      const next = { ...prev };
      if (err) {
        next[field] = err;
      } else {
        delete next[field];
      }
      return next;
    });
  }

  function validateApplicationForm() {
    const checks = [
      ['storeName', storeName, 'merchant-store-name'],
      ['businessType', businessType, 'merchant-business-type'],
      ['primaryCategory', primaryCategory, 'merchant-primary-category'],
      ['campusPickupLocation', campusPickupLocation, 'merchant-pickup-location'],
      ['firstName', firstName, 'merchant-first-name'],
      ['surname', surname, 'merchant-surname'],
      ['contactEmail', verifiedAccountEmail, 'merchant-contact-email'],
      ['contactPhone', contactPhone, 'merchant-contact-phone'],
      ['businessDescription', businessDescription, 'merchant-description'],
      ['agreedTerms', agreedTerms, 'merchant-agreed-terms'],
    ];

    const nextErrors = {};
    let firstInvalidId = null;

    for (const [field, value, elementId] of checks) {
      const err = validateSingleField(field, value);
      if (err) {
        nextErrors[field] = err;
        if (!firstInvalidId) firstInvalidId = elementId;
      }
    }

    return { nextErrors, firstInvalidId };
  }

  function handleClearForm() {
    setStoreName('');
    setBusinessType('');
    setPrimaryCategory('');
    setCampusPickupLocation('');
    setFirstName(profile?.full_name?.split(' ')[0] || '');
    setSurname(profile?.full_name?.split(' ').slice(1).join(' ') || '');
    setContactPhone(profile?.phone || '');
    setBusinessDescription('');
    setDocFileName('');
    setDocFile(null);
    setDeliveryAvailable(false);
    setAgreedTerms(false);
    setError('');
    setFieldErrors({});
  }

  function buildStructuredBio() {
    const parts = [businessDescription.trim()];
    const meta = [];
    if (businessType) meta.push(`Type: ${businessType}`);
    if (primaryCategory) meta.push(`Category: ${primaryCategory}`);
    if (firstName || surname) meta.push(`Contact: ${`${firstName} ${surname}`.trim()}`);
    if (meta.length) parts.push(`[${meta.join(' | ')}]`);
    return parts.filter(Boolean).join('\n');
  }

  async function handleApplicationSubmit(event) {
    event.preventDefault();
    setError('');
    setStatusMessage('');

    const { nextErrors, firstInvalidId } = validateApplicationForm();
    const errorMessages = Object.values(nextErrors);
    if (errorMessages.length > 0) {
      setFieldErrors(nextErrors);
      setError(
        errorMessages.length === 1
          ? errorMessages[0]
          : `Please fix the ${errorMessages.length} highlighted field(s) before submitting.`
      );
      if (firstInvalidId) {
        const el = document.getElementById(firstInvalidId);
        if (el) {
          el.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
          el.focus?.({ preventScroll: true });
        }
      }
      return;
    }

    setFieldErrors({});

    setSaving(true);
    let verificationDocPath = '';
    if (docFile) {
      const { data: uploadedDoc } = await uploadVerificationDocument(docFile);
      if (uploadedDoc?.path) {
        verificationDocPath = uploadedDoc.path;
      }
    }

    const { data, error: saveError } = await submitSellerApplication({
      storeName,
      campusPickupLocation,
      bio: buildStructuredBio(),
      deliveryAvailable,
      businessType,
      primaryCategory,
      contactEmail: verifiedAccountEmail,
      contactPhone: normalizeEthiopianPhone(contactPhone),
      verificationDocPath,
    });
    setSaving(false);

    if (saveError) {
      setError(saveError.message);
      return;
    }

    setApplication(data);
    setReapplying(false);
    await refreshProfile();
    setStatusMessage(
      'Merchant application submitted. Our verification team will review your details.'
    );
  }

  async function handleStoreUpdate(event) {
    event.preventDefault();
    setError('');
    setStatusMessage('');
    setSaving(true);

    const { data, error: saveError } = await updateSellerStoreProfile({
      storeName,
      campusPickupLocation,
      bio: businessDescription,
      deliveryAvailable,
    });
    setSaving(false);

    if (saveError) {
      setError(saveError.message);
      return;
    }

    setApplication(data);
    await refreshProfile();
    setStatusMessage('Store profile updated successfully.');
  }

  if (loading) {
    return (
      <section className="enterprise-page container">
        <LoadingState message="Checking merchant application status..." />
      </section>
    );
  }

  if (portalClosed && sellerStatus === SELLER_STATUS.NONE) {
    return (
      <section className="enterprise-page container">
        <section className="enterprise-card enterprise-card--status">
          <div className="enterprise-status-header">
            <span className="enterprise-status-icon">
              <span className="material-symbols-outlined" aria-hidden="true">
                lock_clock
              </span>
            </span>
            <span className="enterprise-badge">Portal Closed</span>
          </div>

          <header>
            <h1 className="enterprise-heading">Application portal closed</h1>
            <p className="text-muted" style={{ marginTop: 6 }}>
              Merchant onboarding is currently closed. Request a notification below and we will let
              you know as soon as the portal opens.
            </p>
          </header>

          {notifyRequested ? (
            <div className="form-status success" role="status">
              You will be notified when open
            </div>
          ) : null}

          <footer className="enterprise-actions-row">
            <Link to={ROUTES.HOME} className="enterprise-btn-secondary">
              Return to Home
            </Link>
            {!notifyRequested ? (
              <button
                type="button"
                className="enterprise-btn-primary"
                onClick={() => setNotifyRequested(true)}
              >
                <span className="material-symbols-outlined" aria-hidden="true">
                  notifications_active
                </span>
                Notify Me
              </button>
            ) : null}
          </footer>
        </section>
      </section>
    );
  }

  if (sellerStatus === SELLER_STATUS.PENDING) {
    return (
      <section className="enterprise-page container">
        <section className="enterprise-card enterprise-card--status">
          <div className="enterprise-status-header">
            <span className="enterprise-status-icon">
              <span className="material-symbols-outlined" aria-hidden="true">
                hourglass_top
              </span>
            </span>
            <span className="enterprise-badge">Under Review</span>
          </div>

          <header>
            <h1 className="enterprise-heading">Application submitted</h1>
            <p className="text-muted" style={{ marginTop: 6 }}>
              Your merchant application for <strong>{application?.store_name}</strong> is currently
              under review. You will be contacted by the admin or authorizing personnel once your
              identity and business details are verified.
            </p>
          </header>

          <div className="enterprise-showcase-box">Under Review</div>

          <OnboardingChecklist status={sellerStatus} />

          <footer className="enterprise-actions-row">
            <Link to={ROUTES.HOME} className="enterprise-btn-secondary">
              Return to Home
            </Link>
            <Link to={ROUTES.PRODUCTS} className="enterprise-btn-primary">
              Browse Marketplace
            </Link>
          </footer>
        </section>
      </section>
    );
  }

  if (sellerStatus === SELLER_STATUS.REJECTED && !reapplying) {
    return (
      <section className="enterprise-page container">
        <section className="enterprise-card enterprise-card--status">
          <div className="enterprise-status-header">
            <span className="enterprise-status-icon enterprise-status-icon--error">
              <span className="material-symbols-outlined" aria-hidden="true">
                cancel
              </span>
            </span>
            <span className="enterprise-badge enterprise-badge--error">Rejected</span>
          </div>

          <header>
            <h1 className="enterprise-heading">Application rejected</h1>
            <p className="text-muted" style={{ marginTop: 6 }}>
              Your application to become a merchant on GBI Gebeya was not approved at this time.
            </p>
          </header>

          <div className="enterprise-reason-box">
            <span className="enterprise-reason-label">Reason for Rejection</span>
            <p style={{ fontSize: 14 }}>
              {application?.rejection_reason ||
                'Your merchant details could not be verified. Please update your information and reapply.'}
            </p>
          </div>

          <OnboardingChecklist status={sellerStatus} />

          <footer className="enterprise-actions-row">
            <Link to={ROUTES.HOME} className="enterprise-btn-secondary">
              Return to Home
            </Link>
            <button
              type="button"
              className="enterprise-btn-primary"
              onClick={() => setReapplying(true)}
            >
              Reapply Now
            </button>
          </footer>
        </section>
      </section>
    );
  }

  if (isApproved) {
    return (
      <section className="enterprise-page container">
        <div className="enterprise-card enterprise-card--merchant">
          <div className="enterprise-status-header">
            <h1 className="enterprise-heading">Approved Merchant Store</h1>
            <span className="enterprise-badge">Approved</span>
          </div>

          <p className="text-muted">
            Your store <strong>{application?.store_name}</strong> is active. Manage product
            listings, stock quantities, and incoming buyer orders from your Seller Studio.
          </p>

          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            <Link to={ROUTES.SELLER_DASHBOARD} className="enterprise-btn-primary">
              Open Seller Studio
            </Link>
            <Link to={ROUTES.SELLER_PRODUCT_NEW} className="enterprise-btn-secondary">
              Add New Product
            </Link>
          </div>

          <OnboardingChecklist status={sellerStatus} />

          <ErrorBanner message={error} onDismiss={() => setError('')} />
          {statusMessage ? (
            <div className="form-status success" role="status">
              {statusMessage}
            </div>
          ) : null}

          <form className="enterprise-section-divider" onSubmit={handleStoreUpdate}>
            <h2 className="enterprise-section-title">Update Store Profile</h2>

            <div className="form-grid-2">
              <div className="form-field">
                <label htmlFor="approved-store-name">Business / Store Name</label>
                <input
                  id="approved-store-name"
                  type="text"
                  required
                  minLength={2}
                  value={storeName}
                  onChange={(e) => setStoreName(e.target.value)}
                />
              </div>

              <div className="form-field">
                <label htmlFor="approved-pickup">Pickup / Meetup Location</label>
                <input
                  id="approved-pickup"
                  type="text"
                  required
                  minLength={2}
                  value={campusPickupLocation}
                  onChange={(e) => setCampusPickupLocation(e.target.value)}
                />
              </div>
            </div>

            <div className="form-field">
              <label htmlFor="approved-bio">Business Description</label>
              <textarea
                id="approved-bio"
                rows={3}
                value={businessDescription}
                onChange={(e) => setBusinessDescription(e.target.value)}
              />
            </div>

            <label className="checkbox-field">
              <input
                type="checkbox"
                checked={deliveryAvailable}
                onChange={(e) => setDeliveryAvailable(e.target.checked)}
              />
              Seller-arranged delivery available
            </label>

            <div className="enterprise-actions-row">
              <button type="submit" className="enterprise-btn-primary" disabled={saving}>
                {saving ? 'Saving...' : 'Save Store Profile'}
              </button>
            </div>
          </form>
        </div>
      </section>
    );
  }

  return (
    <section className="enterprise-page container">
      <div className="enterprise-card enterprise-card--merchant">
        <header>
          <h1 className="enterprise-heading">Apply to become a merchant</h1>
        </header>

        <OnboardingChecklist status={sellerStatus} />

        <ErrorBanner message={error} onDismiss={() => setError('')} />
        {statusMessage ? (
          <div className="form-status success" role="status">
            {statusMessage}
          </div>
        ) : null}

        <form className="form-stack" onSubmit={handleApplicationSubmit} noValidate>
          <div className="form-stack">
            <h2 className="enterprise-section-title">Business Information</h2>

            <div className="form-grid-2">
              <div className="form-field">
                <label htmlFor="merchant-store-name">Business / Store Name</label>
                <input
                  id="merchant-store-name"
                  type="text"
                  required
                  minLength={2}
                  value={storeName}
                  className={fieldErrors.storeName ? 'input-invalid' : undefined}
                  aria-invalid={Boolean(fieldErrors.storeName)}
                  aria-describedby={fieldErrors.storeName ? 'merchant-store-name-error' : undefined}
                  onChange={(e) => {
                    setStoreName(e.target.value);
                    clearFieldError('storeName');
                  }}
                  onBlur={(e) => handleFieldBlur('storeName', e.target.value)}
                  placeholder="Enter legal or trading name"
                />
                {fieldErrors.storeName ? (
                  <p id="merchant-store-name-error" className="field-error" role="alert">
                    {fieldErrors.storeName}
                  </p>
                ) : null}
              </div>

              <div className="form-field">
                <label htmlFor="merchant-business-type">Business Type</label>
                <select
                  id="merchant-business-type"
                  required
                  value={businessType}
                  className={fieldErrors.businessType ? 'input-invalid' : undefined}
                  aria-invalid={Boolean(fieldErrors.businessType)}
                  aria-describedby={
                    fieldErrors.businessType ? 'merchant-business-type-error' : undefined
                  }
                  onChange={(e) => {
                    setBusinessType(e.target.value);
                    clearFieldError('businessType');
                  }}
                  onBlur={(e) => handleFieldBlur('businessType', e.target.value)}
                >
                  <option value="">Select business type</option>
                  <option value="plc">Private Limited Company (PLC)</option>
                  <option value="sole">Sole Proprietorship</option>
                  <option value="wholesale">Wholesale Distributor</option>
                  <option value="manufacturer">Manufacturer</option>
                </select>
                {fieldErrors.businessType ? (
                  <p id="merchant-business-type-error" className="field-error" role="alert">
                    {fieldErrors.businessType}
                  </p>
                ) : null}
              </div>

              <div className="form-field">
                <label htmlFor="merchant-primary-category">Primary Category</label>
                <select
                  id="merchant-primary-category"
                  required
                  value={primaryCategory}
                  className={fieldErrors.primaryCategory ? 'input-invalid' : undefined}
                  aria-invalid={Boolean(fieldErrors.primaryCategory)}
                  aria-describedby={
                    fieldErrors.primaryCategory ? 'merchant-primary-category-error' : undefined
                  }
                  onChange={(e) => {
                    setPrimaryCategory(e.target.value);
                    clearFieldError('primaryCategory');
                  }}
                  onBlur={(e) => handleFieldBlur('primaryCategory', e.target.value)}
                >
                  <option value="">Select product category</option>
                  <option value="electronics">Electronics &amp; IT</option>
                  <option value="office">Office &amp; Facility Supplies</option>
                  <option value="clothing">Clothing &amp; Apparel</option>
                  <option value="food">Food &amp; Beverages</option>
                  <option value="books">Books &amp; Stationery</option>
                  <option value="other">Other</option>
                </select>
                {fieldErrors.primaryCategory ? (
                  <p id="merchant-primary-category-error" className="field-error" role="alert">
                    {fieldErrors.primaryCategory}
                  </p>
                ) : null}
              </div>

              <div className="form-field">
                <label htmlFor="merchant-pickup-location">Pickup / Meetup Location</label>
                <input
                  id="merchant-pickup-location"
                  type="text"
                  required
                  minLength={2}
                  value={campusPickupLocation}
                  className={fieldErrors.campusPickupLocation ? 'input-invalid' : undefined}
                  aria-invalid={Boolean(fieldErrors.campusPickupLocation)}
                  aria-describedby={
                    fieldErrors.campusPickupLocation ? 'merchant-pickup-location-error' : undefined
                  }
                  onChange={(e) => {
                    setCampusPickupLocation(e.target.value);
                    clearFieldError('campusPickupLocation');
                  }}
                  onBlur={(e) => handleFieldBlur('campusPickupLocation', e.target.value)}
                  placeholder="e.g. Student Union / Main Gate"
                />
                {fieldErrors.campusPickupLocation ? (
                  <p id="merchant-pickup-location-error" className="field-error" role="alert">
                    {fieldErrors.campusPickupLocation}
                  </p>
                ) : null}
              </div>
            </div>
          </div>

          <div className="enterprise-section-divider">
            <h2 className="enterprise-section-title">Primary Contact</h2>

            <div className="form-grid-2">
              <div className="form-field">
                <label htmlFor="merchant-first-name">First Name</label>
                <input
                  id="merchant-first-name"
                  type="text"
                  required
                  autoComplete="given-name"
                  value={firstName}
                  className={fieldErrors.firstName ? 'input-invalid' : undefined}
                  aria-invalid={Boolean(fieldErrors.firstName)}
                  aria-describedby={fieldErrors.firstName ? 'merchant-first-name-error' : undefined}
                  onChange={(e) => {
                    setFirstName(e.target.value);
                    clearFieldError('firstName');
                  }}
                  onBlur={(e) => handleFieldBlur('firstName', e.target.value)}
                  placeholder="Enter first name"
                />
                {fieldErrors.firstName ? (
                  <p id="merchant-first-name-error" className="field-error" role="alert">
                    {fieldErrors.firstName}
                  </p>
                ) : null}
              </div>

              <div className="form-field">
                <label htmlFor="merchant-surname">Surname</label>
                <input
                  id="merchant-surname"
                  type="text"
                  required
                  autoComplete="family-name"
                  value={surname}
                  className={fieldErrors.surname ? 'input-invalid' : undefined}
                  aria-invalid={Boolean(fieldErrors.surname)}
                  aria-describedby={fieldErrors.surname ? 'merchant-surname-error' : undefined}
                  onChange={(e) => {
                    setSurname(e.target.value);
                    clearFieldError('surname');
                  }}
                  onBlur={(e) => handleFieldBlur('surname', e.target.value)}
                  placeholder="Enter surname"
                />
                {fieldErrors.surname ? (
                  <p id="merchant-surname-error" className="field-error" role="alert">
                    {fieldErrors.surname}
                  </p>
                ) : null}
              </div>

              <div className="form-field">
                <label htmlFor="merchant-contact-email">Work Email</label>
                <input
                  id="merchant-contact-email"
                  type="email"
                  readOnly
                  aria-readonly="true"
                  autoComplete="email"
                  value={verifiedAccountEmail}
                  className={fieldErrors.contactEmail ? 'input-invalid' : undefined}
                  aria-invalid={Boolean(fieldErrors.contactEmail)}
                  aria-describedby={
                    fieldErrors.contactEmail
                      ? 'merchant-contact-email-error merchant-contact-email-hint'
                      : 'merchant-contact-email-hint'
                  }
                  style={{ backgroundColor: 'var(--color-surface-muted, #f3f0e8)', cursor: 'not-allowed' }}
                />
                <span id="merchant-contact-email-hint" className="text-muted" style={{ fontSize: 12 }}>
                  Verified from your GBI Gebeya account.
                </span>
                {fieldErrors.contactEmail ? (
                  <p id="merchant-contact-email-error" className="field-error" role="alert">
                    {fieldErrors.contactEmail}
                  </p>
                ) : null}
              </div>

              <div className="form-field">
                <label htmlFor="merchant-contact-phone">Phone Number</label>
                <input
                  id="merchant-contact-phone"
                  type="tel"
                  required
                  autoComplete="tel"
                  inputMode="tel"
                  value={contactPhone}
                  className={fieldErrors.contactPhone ? 'input-invalid' : undefined}
                  aria-invalid={Boolean(fieldErrors.contactPhone)}
                  aria-describedby={
                    fieldErrors.contactPhone
                      ? 'merchant-phone-error merchant-phone-hint'
                      : 'merchant-phone-hint'
                  }
                  onChange={(e) => {
                    setContactPhone(e.target.value);
                    clearFieldError('contactPhone');
                  }}
                  onBlur={(e) => handleFieldBlur('contactPhone', e.target.value)}
                  placeholder="0911223344 or +251911223344"
                />
                <span id="merchant-phone-hint" className="text-muted" style={{ fontSize: 12 }}>
                  10 digits starting with 09/07, or 12 digits starting with +251
                </span>
                {fieldErrors.contactPhone ? (
                  <p id="merchant-phone-error" className="field-error" role="alert">
                    {fieldErrors.contactPhone}
                  </p>
                ) : null}
              </div>
            </div>
          </div>

          <div className="enterprise-section-divider">
            <h2 className="enterprise-section-title">Identity &amp; Verification</h2>

            <div className="form-field">
              <label htmlFor="merchant-description">Business Description</label>
              <textarea
                id="merchant-description"
                rows={3}
                required
                value={businessDescription}
                className={fieldErrors.businessDescription ? 'input-invalid' : undefined}
                aria-invalid={Boolean(fieldErrors.businessDescription)}
                aria-describedby={
                  fieldErrors.businessDescription ? 'merchant-description-error' : undefined
                }
                onChange={(e) => {
                  setBusinessDescription(e.target.value);
                  clearFieldError('businessDescription');
                }}
                onBlur={(e) => handleFieldBlur('businessDescription', e.target.value)}
                placeholder="Briefly describe the products you supply, stock availability, and fulfillment coverage."
              />
              {fieldErrors.businessDescription ? (
                <p id="merchant-description-error" className="field-error" role="alert">
                  {fieldErrors.businessDescription}
                </p>
              ) : null}
            </div>

            <div className="form-field">
              <label htmlFor="license-file-input">Identity Verification Document</label>
              <p className="text-muted" style={{ fontSize: 13 }}>
                Provide a University ID, National ID, Passport, or any official document to confirm
                your identity.
              </p>
              <label htmlFor="license-file-input" className="enterprise-dropzone">
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span className="material-symbols-outlined" style={{ color: '#133A2A' }} aria-hidden="true">
                    upload_file
                  </span>
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 600 }}>
                      {docFileName || 'Upload PDF, JPG, or PNG'}
                    </div>
                    <div className="text-muted" style={{ fontSize: 12 }}>
                      Maximum file size 10 MB
                    </div>
                  </div>
                </div>
                <span className="enterprise-dropzone__btn">Choose File</span>
                <input
                  id="license-file-input"
                  type="file"
                  accept=".pdf,.jpg,.jpeg,.png"
                  className="enterprise-dropzone__input"
                  onChange={handleDocChange}
                />
              </label>
              {fieldErrors.docFile ? (
                <p className="field-error" role="alert">
                  {fieldErrors.docFile}
                </p>
              ) : null}
            </div>

            <label className="checkbox-field">
              <input
                type="checkbox"
                checked={deliveryAvailable}
                onChange={(e) => setDeliveryAvailable(e.target.checked)}
              />
              Seller-arranged delivery available
            </label>
          </div>

          <div className="enterprise-section-divider">
            <label className="checkbox-field" htmlFor="merchant-agreed-terms">
              <input
                id="merchant-agreed-terms"
                type="checkbox"
                required
                checked={agreedTerms}
                aria-invalid={Boolean(fieldErrors.agreedTerms)}
                aria-describedby={fieldErrors.agreedTerms ? 'merchant-terms-error' : undefined}
                onChange={(e) => {
                  setAgreedTerms(e.target.checked);
                  clearFieldError('agreedTerms');
                }}
              />
              <span>
                I confirm that the business details provided are accurate and agree to the GBI Gebeya
                Merchant Terms.
              </span>
            </label>
            {fieldErrors.agreedTerms ? (
              <p id="merchant-terms-error" className="field-error" role="alert" style={{ marginTop: 6 }}>
                {fieldErrors.agreedTerms}
              </p>
            ) : null}

            {error ? (
              <p className="field-error" role="alert" style={{ marginTop: 12 }}>
                {error}
              </p>
            ) : null}

            <div className="enterprise-actions-row">
              {reapplying ? (
                <button
                  type="button"
                  className="enterprise-btn-secondary"
                  onClick={() => setReapplying(false)}
                >
                  Back to Status
                </button>
              ) : null}
              <button
                type="button"
                className="enterprise-btn-secondary"
                onClick={handleClearForm}
              >
                Clear Form
              </button>
              <button type="submit" className="enterprise-btn-primary" disabled={saving}>
                {saving ? 'Submitting...' : 'Submit Application'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </section>
  );
}
