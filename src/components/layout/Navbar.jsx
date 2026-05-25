import '../../styles/navbar.css';
import logo from '../../../dist/assets/logo-light.png';
import { useNavActions } from '../../context/NavActionsContext';

// Prev options download, settings and profile 
// TODO: set icons as window.__resources
export default function Navbar({ active = 'Dashboard', onNavigate }) {
  const { navActions } = useNavActions();
  const options = [];
  return (
     <nav className="bp-navbar">
      <div className="bp-nav-left">
        <div className="bp-logo-mark">
          <img src={logo} alt="BlackPrint" />
        </div>
        <div className="bp-nav-tabs">
          {options.map(t => (
            <button key={t} className={`bp-nav-tab ${t === active ? 'active' : ''}`} onClick={() => onNavigate?.(t)}>{t}</button>
          ))}
        </div>
      </div>
      <div className="bp-nav-right">
        {navActions}
        {/* <button className="bp-icon-btn" title="History"><img src={window.__resources.icHistory}/></button>
        <button className="bp-icon-btn" title="Settings"><img src={window.__resources.icSettings}/></button> */}
        <div className="bp-profile">
          <div className="bp-avatar">GB</div>
          <span>Gilberto BP</span>
        </div>
      </div>
    </nav>
  );
}
