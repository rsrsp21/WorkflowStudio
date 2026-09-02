export type UiIconName = 'plus' | 'trash' | 'remove' | 'close' | 'search';

export default function UiIcon({ name }: { name: UiIconName }) {
  return (
    <svg className="dash-icon" viewBox="0 0 24 24" aria-hidden="true">
      {name === 'plus' ? (
        <path d="M12 5v14M5 12h14" />
      ) : name === 'trash' || name === 'remove' ? (
        <><path d="M5 7h14M9 7V4.75h6V7M7.25 7l.8 12h7.9l.8-12" /><path d="M10 10.5v5M14 10.5v5" /></>
      ) : name === 'search' ? (
        <><circle cx="10.75" cy="10.75" r="6.25" /><path d="m15.5 15.5 4 4" /></>
      ) : (
        <path d="m7 7 10 10M17 7 7 17" />
      )}
    </svg>
  );
}
