import { Gamepad2 } from 'lucide-react';

export default function EmptyState({ title, description, action }) {
  return <div className="empty-state"><span className="empty-icon"><Gamepad2 size={25} /></span><h3>{title}</h3><p>{description}</p>{action}</div>;
}
