import Navbar from './Navbar';

export default function Layout({ children, activePage, onNavigate }) {
  return (
    <>
      <Navbar active={activePage} onNavigate={onNavigate} />
      <main style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        {children}
      </main>
    </>
  );
}
