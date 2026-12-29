export type Tab = 'today' | 'grid';

/** The two bottom buttons. They stay put when a short screen scrolls. */
export const Nav = ({ on, onTab }: { on: Tab; onTab(tab: Tab): void }) => (
  <nav className="nav foot">
    <button aria-current={on === 'today' ? 'page' : undefined} onClick={() => onTab('today')}>
      Today
    </button>
    <button aria-current={on === 'grid' ? 'page' : undefined} onClick={() => onTab('grid')}>
      Grid
    </button>
  </nav>
);

/** One mark for each clean day. */
export const Days = ({ done, of }: { done: number; of: number }) => (
  <div className="days" aria-hidden="true">
    {Array.from({ length: of }, (_, i) => (
      <i key={i} className={i < done ? 'on' : ''} />
    ))}
  </div>
);
