import { createContext, useContext, useState, useCallback } from 'react';

/**
 * NavActionsContext — lets any descendant inject content into the Navbar's
 * right section without prop-drilling through Layout / App.
 *
 * Usage (consumer — e.g. DashboardPage):
 *   const { setNavActions } = useNavActions();
 *   useEffect(() => {
 *     setNavActions(<button onClick={fn}>Download</button>);
 *     return () => setNavActions(null);   // clean up on unmount
 *   }, [deps]);
 *
 * Usage (renderer — Navbar):
 *   const { navActions } = useNavActions();
 *   return <nav>... {navActions} ...</nav>;
 */
const NavActionsContext = createContext(null);

export function NavActionsProvider({ children }) {
  const [navActions, setNavActionsState] = useState(null);

  const setNavActions = useCallback((content) => {
    setNavActionsState(content);
  }, []);

  return (
    <NavActionsContext.Provider value={{ navActions, setNavActions }}>
      {children}
    </NavActionsContext.Provider>
  );
}

export function useNavActions() {
  const ctx = useContext(NavActionsContext);
  if (!ctx) throw new Error('useNavActions must be used inside NavActionsProvider');
  return ctx;
}
