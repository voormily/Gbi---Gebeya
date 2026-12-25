/**
 * Contact the Development Team Page (`/contact-dev`)
 *
 * Provides bug-report and support contact instructions along with the direct link to the
 * team's Telegram group channel.
 */
import { Link } from 'react-router-dom';
import { ROUTES } from '../utils/routes.js';

const TELEGRAM_GROUP_URL = 'https://t.me/c/4464262735/1';

export default function ContactDevPage() {
  return (
    <>
      <section className="page-header">
        <div className="container">
          <nav className="breadcrumb" aria-label="Breadcrumb">
            <Link to={ROUTES.HOME}>Home</Link>
            <span aria-hidden="true">/</span>
            <span>Contact the Dev</span>
          </nav>
          <h1>Contact the Dev Team</h1>
          <p>Questions, bug reports, feedback, or marketplace support.</p>
        </div>
      </section>

      <section className="page-section container">
        <div className="panel legal-content" style={{ maxWidth: 680 }}>
          <h2>Reach Us on Telegram</h2>
          <p>
            The fastest way to contact the GBI Gebeya development team is through our group
            Telegram channel. Share bug screenshots, feature suggestions, or questions about orders,
            seller onboarding, and account issues.
          </p>

          <div style={{ marginTop: 18, marginBottom: 24 }}>
            <a
              href={TELEGRAM_GROUP_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-primary"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}
            >
              <span className="material-symbols-rounded" aria-hidden="true">
                send
              </span>
              Open Telegram Group
            </a>
            <p className="text-muted" style={{ fontSize: 13, marginTop: 8, wordBreak: 'break-all' }}>
              Link:{' '}
              <a href={TELEGRAM_GROUP_URL} target="_blank" rel="noopener noreferrer">
                {TELEGRAM_GROUP_URL}
              </a>
            </p>
          </div>

          <h2>What to Include When Reporting an Issue</h2>
          <ul>
            <li>The page or route where the issue occurred (e.g. <code>/orders</code> or <code>/sell</code>).</li>
            <li>What you expected to happen and what happened instead.</li>
            <li>A screenshot if helpful — never share your password or verification codes.</li>
          </ul>

          <p className="text-muted" style={{ fontSize: 14, marginTop: 16 }}>
            Please also review our <Link to={ROUTES.PRIVACY_POLICY}>Privacy Policy</Link> and{' '}
            <Link to={ROUTES.USER_AGREEMENT}>User Agreement</Link>.
          </p>
        </div>
      </section>
    </>
  );
}
