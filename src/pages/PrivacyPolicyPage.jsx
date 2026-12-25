/**
 * Privacy Policy Page (`/privacy-policy`)
 *
 * Static informational page documenting what user data GBI Gebeya collects, how it is used,
 * and privacy protections for campus buyers and sellers.
 */
import { Link } from 'react-router-dom';
import { ROUTES } from '../utils/routes.js';

export default function PrivacyPolicyPage() {
  return (
    <>
      <section className="page-header">
        <div className="container">
          <nav className="breadcrumb" aria-label="Breadcrumb">
            <Link to={ROUTES.HOME}>Home</Link>
            <span aria-hidden="true">/</span>
            <span>Privacy Policy</span>
          </nav>
          <h1>Privacy Policy</h1>
          <p>Last updated: December 2026</p>
        </div>
      </section>

      <section className="page-section container">
        <article className="panel legal-content">
          <h2>1. Overview</h2>
          <p>
            GBI Gebeya is a university-focused campus marketplace built to help student buyers and
            approved campus sellers connect safely. This Privacy Policy explains what information we
            collect, how we use it, and how we protect your privacy.
          </p>

          <h2>2. Information We Collect</h2>
          <ul>
            <li>
              <strong>Account Details:</strong> Your full name, email address, optional profile
              photo, phone number, and campus pickup location.
            </li>
            <li>
              <strong>Seller Applications:</strong> Store name, pickup details, business category,
              and optional student ID / verification document stored in a private bucket visible
              only to you and platform administrators.
            </li>
            <li>
              <strong>Orders &amp; Marketplace Activity:</strong> Items ordered, fulfillment
              method, meetup location, contact phone for handoff, order notes, and cancellation
              details.
            </li>
            <li>
              <strong>Moderation &amp; Appeals:</strong> Suspension reasons and one-time ban
              appeal messages when applicable.
            </li>
          </ul>

          <h2>3. How We Use Your Information</h2>
          <ul>
            <li>To create and manage your account and authenticate sign-ins.</li>
            <li>To process campus pickup and seller-arranged delivery orders.</li>
            <li>To verify campus sellers and review moderation issues or appeals.</li>
            <li>To keep the marketplace safe, prevent abuse, and improve platform reliability.</li>
          </ul>

          <h2>4. Privacy &amp; Access Controls</h2>
          <p>
            Data is protected with PostgreSQL Row Level Security (RLS). Public storefronts never
            expose your email address, phone number, or verification documents. Administrators see a
            privacy-minimized directory of registered accounts (name, email, and profile picture)
            unless additional order or seller review details are required for moderation.
          </p>

          <h2>5. Data Storage &amp; Security</h2>
          <p>
            GBI Gebeya uses Supabase for authentication, database storage, and file hosting, with
            Cloudflare Turnstile bot protection on authentication forms. We never sell your personal
            information to third parties.
          </p>

          <h2>6. Your Choices &amp; Contact</h2>
          <p>
            You may update your profile details and avatar anytime from your{' '}
            <Link to={ROUTES.PROFILE}>Profile</Link>. For privacy questions or removal requests,
            visit our <Link to={ROUTES.CONTACT_DEV}>Contact the Dev</Link> page.
          </p>
        </article>
      </section>
    </>
  );
}
