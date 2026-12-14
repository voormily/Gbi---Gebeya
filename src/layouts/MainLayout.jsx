export default function MainLayout({ children }) {
  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="container app-header__inner">
          <p className="app-brand">GBI Gebeya</p>
          <span className="app-badge">University Marketplace</span>
        </div>
      </header>

      <main className="app-main">
        <div className="container">{children}</div>
      </main>

      <footer className="app-footer">
        <div className="container">GBI Gebeya — Initial Application Foundation</div>
      </footer>
    </div>
  );
}
