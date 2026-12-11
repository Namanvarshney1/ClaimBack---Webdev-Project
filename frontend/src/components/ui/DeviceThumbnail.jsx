const DEVICE_ICONS = {
  laptop: 'laptop_mac',
  phone: 'smartphone',
  tablet: 'tablet_mac',
  audio: 'headphones',
};

export function DeviceThumbnail({ type = 'laptop', className = 'w-full h-36' }) {
  const icon = DEVICE_ICONS[type] || 'devices';

  return (
    <div
      className={`bg-surface-sidebar flex items-center justify-center border-b border-outline relative overflow-hidden ${className}`}
      aria-hidden="true"
    >
      <div className="w-14 h-14 rounded-md bg-primary-container border border-outline flex items-center justify-center text-secondary">
        <span className="material-symbols-outlined text-[28px]">{icon}</span>
      </div>
    </div>
  );
}
