import MainLayout from './layouts/MainLayout.jsx';

export default function App() {
  return (
    <MainLayout>
      <section className="foundation-card" aria-labelledby="foundation-heading">
        <h1 id="foundation-heading" className="foundation-card__title">
          GBI Gebeya
        </h1>
        <p className="foundation-card__text">
          Shared React + Vite application foundation is initialized and ready for team development.
        </p>
        <p className="foundation-card__accent">
          Feature modules, Supabase integration, and marketplace pages will be added by the team.
        </p>
      </section>
    </MainLayout>
  );
}
