'use client';

import { useEffect, useState } from 'react';

export function FAB() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const handler = () => setVisible(true);
    window.addEventListener('open-command-palette', handler);
    return () => window.removeEventListener('open-command-palette', handler);
  }, []);

  const trigger = () => {
    window.dispatchEvent(new CustomEvent('open-command-palette'));
  };

  return (
    <button
      onClick={trigger}
      className="fixed bottom-lg right-lg h-14 w-14 bg-farm-primary text-white rounded-full shadow-lg flex items-center justify-center transition-all hover:scale-105 active:scale-95 group z-50"
    >
      <span className="material-symbols-outlined text-3xl">add</span>
      <span className="absolute right-full mr-md px-lg py-2 bg-farm-on-background text-white rounded-lg text-xs font-bold whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity">
        New Activity
      </span>
      {visible && null}
    </button>
  );
}
