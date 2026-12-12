import { CalendarDays, ChartNoAxesColumn, Map as MapIcon, Sun } from 'lucide-react';
import { NavLink } from 'react-router-dom';

const ITEMS = [
  { to: '/', label: 'Aujourd’hui', Icon: Sun, end: true },
  { to: '/planning', label: 'Planning', Icon: CalendarDays, end: false },
  { to: '/parcours', label: 'Parcours', Icon: MapIcon, end: false },
  { to: '/progres', label: 'Progrès', Icon: ChartNoAxesColumn, end: false },
];

export function BottomNav() {
  return (
    <nav className="bottom-nav" aria-label="Navigation principale">
      <div className="bottom-nav-inner">
        {ITEMS.map(({ to, label, Icon, end }) => (
          <NavLink key={to} to={to} end={end} className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}>
            <Icon size={22} strokeWidth={2} />
            {label}
          </NavLink>
        ))}
      </div>
    </nav>
  );
}
