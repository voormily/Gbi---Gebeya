/**
 * User Agreement Page (`/user-agreement`)
 *
 * Static informational page outlining campus marketplace rules, user responsibilities,
 * and acceptable conduct on GBI Gebeya.
 */
import { Link } from 'react-router-dom';
import { ROUTES } from '../utils/routes.js';

export default function UserAgreementPage() {
  return (
    <>
      <section className="page-header">
        <div className="container">
          <nav className="breadcrumb" aria-label="Breadcrumb">
            <Link to={ROUTES.HOME}>Home</Link>
            <span aria-hidden="true">/</span>
            <span>User Agreement</span>
          </nav>
          <h1>User Agreement</h1>
          <p>Last updated: December 2026</p>
        </div>
      </section>

      <section className="page-section container">
        <article className="panel legal-content">
          <h2>1. Acceptance of Terms</h2>
          <p>
            By creating an account or using GBI Gebeya, you agree to follow this User Agreement and
            our <Link to={ROUTES.PRIVACY_POLICY}>Privacy Policy</Link>. If you do not agree, please
            do not use the platform.
          </p>

          <h2>2. Campus Community Conduct</h2>
          <ul>
            <li>Provide accurate account details, pickup locations, and valid contact numbers.</li>
            <li>Treat fellow students, buyers, sellers, and administrators with respect.</li>
            <li>
              Do not post illegal, dangerous, fraudulent, plagiarized, or inappropriate content or
              listings.
            </li>
            <li>Do not attempt to bypass authentication, security checks, or role restrictions.</li>
          </ul>

          <h2>3. Buying &amp; Selling</h2>
          <ul>
            <li>
              <strong>Orders:</strong> Placing an order reserves listed stock for campus pickup or
              seller-arranged delivery. Meet in safe, well-lit campus locations whenever possible.
            </li>
            <li>
              <strong>Cancellations:</strong> Buyers may cancel pending orders. Sellers may cancel
              single-seller pending orders only when necessary and must provide an honest reason
              (e.g., out of stock, buyer out of reach, or unable to fulfill).
            </li>
            <li>
              <strong>Seller Approval:</strong> Selling requires administrator approval. Repeated
              cancellations, misleading items, or misconduct may result in store removal or account
              suspension.
            </li>
          </ul>

          <h2>4. Account Bans &amp; One-Time Appeals</h2>
          <p>
            Administrators may suspend or ban accounts that violate these rules. Banned accounts can
            sign in only to view the reason for the ban, log out, or submit{' '}
            <strong>one appeal</strong> for administrator review. Approved appeals restore access;
            rejected appeals are final.
          </p>

          <h2>5. Platform Disclaimer</h2>
          <p>
            GBI Gebeya is a student-built campus marketplace project connecting community members
            for direct campus handoffs. Verify item condition before completing any exchange.
          </p>

          <h2>6. Questions</h2>
          <p>
            Need help with these terms or your account? Reach out via{' '}
            <Link to={ROUTES.CONTACT_DEV}>Contact the Dev</Link>.
          </p>
        </article>
      </section>
    </>
  );
}
