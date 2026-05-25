import { useState } from 'react';
import Layout from './components/layout/Layout';
import DashboardPage from './pages/DashboardPage';
import { NavActionsProvider } from './context/NavActionsContext';

const Placeholder = ({ name }) => (
  <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: 'var(--s-4)', color: 'var(--fg-3)', fontFamily: 'var(--font-ui)' }}>
    <span style={{ fontSize: 48 }}>🔲</span>
    <span style={{ fontSize: 'var(--fs-lg)', fontWeight: 600 }}>{name}</span>
    <span style={{ fontSize: 'var(--fs-sm)' }}>Módulo en construcción — próximamente disponible</span>
  </div>
);

const PAGES = {
  'Dashboard': DashboardPage,
};

export default function App() {
  const [activePage, setActivePage] = useState('Dashboard');
  const Page = PAGES[activePage] ?? DashboardPage;

  return (
    <NavActionsProvider>
      <Layout activePage={activePage} onNavigate={setActivePage}>
        <Page />
      </Layout>
    </NavActionsProvider>
  );
}
