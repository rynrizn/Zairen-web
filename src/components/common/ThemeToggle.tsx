import { useEffect, useState } from 'react';
import { Sun, Moon } from 'lucide-react';

export function ThemeToggle({ className = '' }: { className?: string }) {
  const [theme, setTheme] = useState<'dark' | 'light'>('light');

  useEffect(() => {
    const updateTheme = () => {
      const isDark = document.documentElement.classList.contains('dark');
      setTheme(isDark ? 'dark' : 'light');
    };
    updateTheme();
    window.addEventListener('pageshow', updateTheme);
    window.addEventListener('storage', updateTheme);
    window.addEventListener('zairen-theme-change', updateTheme);
    return () => {
      window.removeEventListener('pageshow', updateTheme);
      window.removeEventListener('storage', updateTheme);
      window.removeEventListener('zairen-theme-change', updateTheme);
    };
  }, []);

  const toggleTheme = () => {
    const root = document.documentElement;
    const next = root.classList.contains('dark') ? 'light' : 'dark';
    setTheme(next);
    root.classList.toggle('dark', next === 'dark');
    root.classList.toggle('light', next === 'light');
    localStorage.setItem('zairen_theme', next);
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', next === 'dark' ? '#0C0C0C' : '#F4F1E8');
    window.dispatchEvent(new Event('zairen-theme-change'));
  };

  return (
    <button
      id="theme-toggle-btn"
      type="button"
      onClick={toggleTheme}
      title={theme === 'dark' ? 'Cambiar a Modo Claro' : 'Cambiar a Modo Oscuro'}
      aria-label="Alternar tema claro/oscuro"
      aria-pressed={theme === 'dark'}
      className={`theme-toggle-btn w-9 h-9 rounded-none flex items-center justify-center transition-colors cursor-pointer border bg-store-raised hover:bg-store-panel text-store-text border-store-border ${className}`}
    >
      {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
    </button>
  );
}
