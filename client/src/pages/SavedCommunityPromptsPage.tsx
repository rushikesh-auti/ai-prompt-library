import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { FiBookmark } from "react-icons/fi";
import CommunityLayout from "../components/community/CommunityLayout";
import CommunityPromptCard from "../components/community/CommunityPromptCard";
import { getBookmarkedPrompts } from "../services/communityApi";
import type { CommunityPrompt } from "../types/community";

const getErrorMessage = (error: unknown) =>
  error &&
  typeof error === "object" &&
  "response" in error &&
  error.response &&
  typeof error.response === "object" &&
  "data" in error.response &&
  error.response.data &&
  typeof error.response.data === "object" &&
  "message" in error.response.data
    ? String(error.response.data.message)
    : "Saved prompts could not be loaded.";

export default function SavedCommunityPromptsPage() {
  const [prompts, setPrompts] = useState<CommunityPrompt[]>([]);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [loadedPage, setLoadedPage] = useState(0);
  const [requestError, setRequestError] = useState<{ page: number; message: string } | null>(null);
  const loading = loadedPage !== page;
  const error = requestError?.page === page ? requestError.message : null;

  useEffect(() => {
    let active = true;
    getBookmarkedPrompts({ page, limit: 12 })
      .then((result) => {
        if (!active) return;
        setPrompts(result.prompts);
        setPages(result.pages);
      })
      .catch((requestError: unknown) => {
        if (active) {
          setRequestError({ page, message: getErrorMessage(requestError) });
        }
      })
      .finally(() => {
        if (active) setLoadedPage(page);
      });
    return () => {
      active = false;
    };
  }, [page]);

  return (
    <CommunityLayout>
      <div className="mb-7">
        <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-violet-50 px-3 py-1 text-xs font-semibold text-violet-700 dark:bg-violet-950/50 dark:text-violet-300">
          <FiBookmark size={14} /> YOUR COLLECTION
        </div>
        <h1 className="text-3xl font-bold tracking-tight">Saved community prompts</h1>
        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">Public prompts you have bookmarked for later.</p>
      </div>
      {loading ? (
        <div role="status" className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 3 }, (_, index) => <div key={index} className="h-72 animate-pulse rounded-2xl bg-white dark:bg-slate-900" />)}
        </div>
      ) : error ? (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/30 dark:text-red-200">{error}</div>
      ) : prompts.length ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {prompts.map((prompt) => <CommunityPromptCard key={prompt._id} prompt={prompt} showActions={false} />)}
        </div>
      ) : (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center dark:border-slate-700 dark:bg-slate-900">
          <h2 className="text-lg font-semibold">No saved prompts yet</h2>
          <p className="mt-2 text-sm text-slate-500">Bookmark useful prompts and they will appear here.</p>
          <Link to="/community" className="mt-4 inline-block text-sm font-semibold text-violet-700 dark:text-violet-300">Explore prompts</Link>
        </div>
      )}
      {!loading && !error && pages > 1 && (
        <nav aria-label="Saved prompt pages" className="mt-7 flex items-center justify-center gap-3">
          <button type="button" disabled={page === 1} onClick={() => setPage((current) => current - 1)} className="rounded-lg border border-slate-200 px-3 py-2 text-sm disabled:opacity-40 dark:border-slate-700">Previous</button>
          <span className="text-sm text-slate-500">Page {page} of {pages}</span>
          <button type="button" disabled={page === pages} onClick={() => setPage((current) => current + 1)} className="rounded-lg border border-slate-200 px-3 py-2 text-sm disabled:opacity-40 dark:border-slate-700">Next</button>
        </nav>
      )}
    </CommunityLayout>
  );
}
