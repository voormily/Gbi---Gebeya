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
  const { profile, refreshProfile } = useAuth();
  const portalClosed = import.meta.env?.VITE_MERCHANT_PORTAL_CLOSED === 'true';

  const [application, setApplication] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [reapplying, setReapplying] = useState(false);
  const [notifyRequested, setNotifyRequested] = useState(false);
  const [error, setError] = useState('');
  const [statusMessage, setStatusMessage] = useState('');

  const [storeName, setStoreName] = useState('');
  const [businessType, setBusinessType] = useState('');
  const [primaryCategory, setPrimaryCategory] = useState('');
  const [campusPickupLocation, setCampusPickupLocation] = useState('');
  const [firstName, setFirstName] = useState(() => profile?.full_name?.split(' ')[0] || '');
  const [surname, setSurname] = useState(
    () => profile?.full_name?.split(' ').slice(1).join(' ') || ''
  );
  const [contactEmail, setContactEmail] = useState(() => profile?.email || '');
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
      setError('Identity document must be a PDF, JPG, or PNG file.');
      return;
    }
    if (file.size > MAX_DOC_BYTES) {
      setError('Identity document must be 10 MB or smaller.');
      return;
    }

    setError('');
    setDocFileName(file.name);
    setDocFile(file);
  }

  function handleClearForm() {
    setStoreName('');
    setBusinessType('');
    setPrimaryCategory('');
    setCampusPickupLocation('');
    setFirstName(profile?.full_name?.split(' ')[0] || '');
    setSurname(profile?.full_name?.split(' ').slice(1).join(' ') || '');
    setContactEmail(profile?.email || '');
    setContactPhone(profile?.phone || '');
    setBusinessDescription('');
    setDocFileName('');
    setDocFile(null);
    setDeliveryAvailable(false);
    setAgreedTerms(false);
    setError('');
  }

  function buildStructuredBio() {
    const parts = [businessDescription.trim()];
    const meta = [];
    if (businessType) meta.push(`Type: ${businessType}`);
    if (primaryCategory) meta.push(`Category: ${primaryCategory}`);
    if (firstName || surname) meta.push(`Contact: ${`${firstName} ${surname}`.trim()}`);
    if (contactEmail) meta.push(`Email: ${contactEmail.trim()}`);
    if (contactPhone) meta.push(`Phone: ${normalizeEthiopianPhone(contactPhone)}`);
    if (docFileName) meta.push(`Verification Doc: ${docFileName}`);
    if (docFileName) meta.push(`Verification Doc: ${docFileName}`);
    if (meta.length) parts.push(`[${meta.join(' | ')}]`);
    return parts.filter(Boolean).join('\n');
  }

  async function handleApplicationSubmit(event) {
    event.preventDefault();
    setError('');
    setStatusMessage('');

    const storeErr = validateRequiredText(storeName, 'Business / Store Name', 2);
    if (storeErr) {
      setError(storeErr);
      return;
    }

    const pickupErr = validateRequiredText(campusPickupLocation, 'Campus pickup location', 2);
    if (pickupErr) {
      setError(pickupErr);
      return;
    }

    const emailErr = validateEmail(contactEmail);
    if (emailErr) {
      setError(emailErr);
      return;
    }

    const phoneErr = validateEthiopianPhone(contactPhone, { required: true });
    if (phoneErr) {
      setError(phoneErr);
      return;
    }

    if (!agreedTerms) {
      setError('Please confirm that your details are accurate and agree to the Merchant Terms.');
      return;
    }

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
      contactEmail: contactEmail.trim(),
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

        <form className="form-stack" onSubmit={handleApplicationSubmit}>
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
                  onChange={(e) => setStoreName(e.target.value)}
                  placeholder="Enter legal or trading name"
                />
              </div>

              <div className="form-field">
                <label htmlFor="merchant-business-type">Business Type</label>
                <select
                  id="merchant-business-type"
                  required
                  value={businessType}
                  onChange={(e) => setBusinessType(e.target.value)}
                >
                  <option value="">Select business type</option>
                  <option value="plc">Private Limited Company (PLC)</option>
                  <option value="sole">Sole Proprietorship</option>
                  <option value="wholesale">Wholesale Distributor</option>
                  <option value="manufacturer">Manufacturer</option>
                </select>
              </div>

              <div className="form-field">
                <label htmlFor="merchant-primary-category">Primary Category</label>
                <select
                  id="merchant-primary-category"
                  required
                  value={primaryCategory}
                  onChange={(e) => setPrimaryCategory(e.target.value)}
                >
                  <option value="">Select product category</option>
                  <option value="electronics">Electronics &amp; IT</option>
                  <option value="office">Office &amp; Facility Supplies</option>
                  <option value="clothing">Clothing &amp; Apparel</option>
                  <option value="food">Food &amp; Beverages</option>
                  <option value="books">Books &amp; Stationery</option>
                  <option value="other">Other</option>
                </select>
              </div>

              <div className="form-field">
                <label htmlFor="merchant-pickup-location">Pickup / Meetup Location</label>
                <input
                  id="merchant-pickup-location"
                  type="text"
                  required
                  minLength={2}
                  value={campusPickupLocation}
                  onChange={(e) => setCampusPickupLocation(e.target.value)}
                  placeholder="e.g. Student Union / Main Gate"
                />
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
                  onChange={(e) => setFirstName(e.target.value)}
                  placeholder="Enter first name"
                />
              </div>

              <div className="form-field">
                <label htmlFor="merchant-surname">Surname</label>
                <input
                  id="merchant-surname"
                  type="text"
                  required
                  autoComplete="family-name"
                  value={surname}
                  onChange={(e) => setSurname(e.target.value)}
                  placeholder="Enter surname"
                />
              </div>

              <div className="form-field">
                <label htmlFor="merchant-contact-email">Work Email</label>
                <input
                  id="merchant-contact-email"
                  type="email"
                  required
                  autoComplete="email"
                  inputMode="email"
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  placeholder="name@company.com"
                />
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
                  onChange={(e) => setContactPhone(e.target.value)}
                  placeholder="0911223344 or +251911223344"
                  aria-describedby="merchant-phone-hint"
                />
                <span id="merchant-phone-hint" className="text-muted" style={{ fontSize: 12 }}>
                  10 digits starting with 09/07, or 12 digits starting with +251
                </span>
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
                onChange={(e) => setBusinessDescription(e.target.value)}
                placeholder="Briefly describe the products you supply, stock availability, and fulfillment coverage."
              />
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
            <label className="checkbox-field">
              <input
                type="checkbox"
                required
                checked={agreedTerms}
                onChange={(e) => setAgreedTerms(e.target.checked)}
              />
              <span>
                I confirm that the business details provided are accurate and agree to the GBI Gebeya
                Merchant Terms.
              </span>
            </label>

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
