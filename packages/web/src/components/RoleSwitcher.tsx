import { ShoppingBasket, Truck, Wheat } from 'lucide-react';
import type { Role } from '../types';

type Props = {
  role: Role;
  onChange: (role: Role) => void;
};

export default function RoleSwitcher({ role, onChange }: Props) {
  const roles: { key: Role; label: string; icon: JSX.Element }[] = [
    {
      key: 'seller',
      label: 'Sell',
      icon: <Wheat size={17} aria-hidden="true" />,
    },
    {
      key: 'buyer',
      label: 'Buy',
      icon: <ShoppingBasket size={17} aria-hidden="true" />,
    },
    {
      key: 'transporter',
      label: 'Transport',
      icon: <Truck size={17} aria-hidden="true" />,
    },
  ];

  return (
    <div className="role-switcher" role="tablist" aria-label="Role switcher">
      {roles.map((r) => (
        <button
          key={r.key}
          type="button"
          role="tab"
          aria-selected={role === r.key}
          className={`role-tab ${role === r.key ? 'active' : ''}`}
          onClick={() => onChange(r.key)}
        >
          {r.icon}
          <span>{r.label}</span>
        </button>
      ))}
    </div>
  );
}
