import { Plus } from "lucide-react";

interface AndroidFabProps {
  visible: boolean;
  label: string;
  onClick: () => void;
}

export function AndroidFab({ visible, label, onClick }: AndroidFabProps) {
  if (!visible) return null;
  return (
    <button
      type="button"
      className="android-fab"
      aria-label={label}
      onClick={onClick}
    >
      <Plus size={20} strokeWidth={2.4} />
      <span>{label}</span>
    </button>
  );
}
