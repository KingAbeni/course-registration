// The top of a card. Clicking it, or pressing Enter or Space on it, opens and closes the card.
export default function ExpandableHeader({ open, onToggle, className, children }) {
  const handleKeyDown = (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault(); // Space would scroll the page
    onToggle();
  };

  return (
    <div
      className={className}
      style={{ cursor: 'pointer' }}
      role="button"
      tabIndex={0}
      aria-expanded={open}
      onClick={onToggle}
      onKeyDown={handleKeyDown}
    >
      {children}
    </div>
  );
}
