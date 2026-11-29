import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { useAppSelector } from "../../store/hooks";

interface CommunityLayoutProps {
  children: ReactNode;
}

export default function CommunityLayout({ children }: CommunityLayoutProps) {
  const { user } = useAppSelector((state) => state.auth);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-white">
      <header className="border-b border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6 lg:px-8">
          <Link to="/community" className="text-lg font-bold tracking-tight">
            Promptwise <span className="text-violet-600">Community</span>
          </Link>
          <nav aria-label="Community navigation" className="flex items-center gap-4 text-sm">
            <Link to="/community" className="font-medium text-slate-600 hover:text-violet-700 dark:text-slate-300 dark:hover:text-violet-300">
              Explore
            </Link>
            {user ? (
              <>
                <Link to="/community/saved" className="font-medium text-slate-600 hover:text-violet-700 dark:text-slate-300 dark:hover:text-violet-300">
                  Saved
                </Link>
                <Link to="/" className="rounded-lg bg-violet-600 px-3 py-2 font-semibold text-white hover:bg-violet-700">
                  My workspace
                </Link>
              </>
            ) : (
              <Link to="/login" state={{ from: "/community" }} className="rounded-lg bg-violet-600 px-3 py-2 font-semibold text-white hover:bg-violet-700">
                Sign in
              </Link>
            )}
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
        {children}
      </main>
    </div>
  );
}
