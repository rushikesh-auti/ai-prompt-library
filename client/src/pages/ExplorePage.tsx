import { useEffect, useMemo, useState } from "react";
import { FiBookOpen, FiSearch, FiTrendingUp } from "react-icons/fi";
import { Link, useLocation, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import CommunityPromptCard from "../components/community/CommunityPromptCard";
import {
  copyCommunityPrompt,
  getCommunityPrompts,
  setCommunityBookmark,
  setCommunityLike,
} from "../services/communityApi";
import { useAppSelector } from "../store/hooks";
import { CATEGORIES, type Category } from "../types/prompt";
import type { CommunityPrompt } from "../types/community";

interface ExplorePageProps {
  search?: string;
  onSearchChange?: (value: string) => void;
}

const PAGE_SIZE = 9;
const getErrorMessage = (error: unknown, fallback: string) =>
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
    : fallback;

export default function ExplorePage({
  search: externalSearch,
  onSearchChange,
}: ExplorePageProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAppSelector((state) => state.auth);
  const [localSearch, setLocalSearch] = useState("");
  const search = externalSearch ?? localSearch;
  const [category, setCategory] = useState<Category | "All">("All");
  const [tag, setTag] = useState("");
  const [sort, setSort] = useState<"newest" | "likes" | "copies">("newest");
  const [prompts, setPrompts] = useState<CommunityPrompt[]>([]);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [completedRequest, setCompletedRequest] = useState("");
  const [requestError, setRequestError] = useState<{ key: string; message: string } | null>(null);
  const [busyPromptId, setBusyPromptId] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);
  const requestKey = JSON.stringify([
    search.trim(),
    category,
    tag,
    sort,
    page,
    retryKey,
  ]);
  const loading = completedRequest !== requestKey;
  const error = requestError?.key === requestKey ? requestError.message : null;

  useEffect(() => {
    let active = true;
    getCommunityPrompts({
      ...(search.trim() ? { search: search.trim() } : {}),
      ...(category !== "All" ? { category } : {}),
      ...(tag ? { tag } : {}),
      sort,
      page,
      limit: PAGE_SIZE,
    })
      .then((result) => {
        if (!active) return;
        setPrompts(result.prompts);
        setTotal(result.total);
        setPage(result.page);
        setPages(result.pages);
        setRequestError(null);
      })
      .catch((requestError: unknown) => {
        if (active) {
          setRequestError({
            key: requestKey,
            message: getErrorMessage(requestError, "Public prompts could not be loaded."),
          });
        }
      })
      .finally(() => {
        if (active) setCompletedRequest(requestKey);
      });
    return () => {
      active = false;
    };
  }, [search, category, tag, sort, page, retryKey, requestKey]);

  const tags = useMemo(
    () => [...new Set(prompts.flatMap((prompt) => prompt.tags))].sort(),
    [prompts],
  );
  const requireUser = () => {
    if (user) return true;
    toast.error("Sign in to interact with community prompts");
    navigate("/login", {
      state: { from: `${location.pathname}${location.search}` },
    });
    return false;
  };
  const updatePrompt = (id: string, updates: Partial<CommunityPrompt>) =>
    setPrompts((current) =>
      current.map((prompt) =>
        prompt._id === id ? { ...prompt, ...updates } : prompt,
      ),
    );
  const handleLike = async (prompt: CommunityPrompt) => {
    if (!requireUser()) return;
    setBusyPromptId(prompt._id);
    try {
      const result = await setCommunityLike(prompt._id, !prompt.likedByMe);
      updatePrompt(prompt._id, {
        likedByMe: result.liked ?? !prompt.likedByMe,
        likeCount: result.likeCount,
      });
    } catch (requestError) {
      toast.error(getErrorMessage(requestError, "Could not update the like."));
    } finally {
      setBusyPromptId(null);
    }
  };
  const handleBookmark = async (prompt: CommunityPrompt) => {
    if (!requireUser()) return;
    setBusyPromptId(prompt._id);
    try {
      const result = await setCommunityBookmark(
        prompt._id,
        !prompt.bookmarkedByMe,
      );
      updatePrompt(prompt._id, {
        bookmarkedByMe: result.bookmarked ?? !prompt.bookmarkedByMe,
      });
      toast.success(prompt.bookmarkedByMe ? "Bookmark removed" : "Prompt saved");
    } catch (requestError) {
      toast.error(getErrorMessage(requestError, "Could not update the bookmark."));
    } finally {
      setBusyPromptId(null);
    }
  };
  const handleReuse = async (prompt: CommunityPrompt) => {
    if (!requireUser()) return;
    setBusyPromptId(prompt._id);
    try {
      await copyCommunityPrompt(prompt._id);
      toast.success("Prompt copied to your private library");
      setRetryKey((current) => current + 1);
    } catch (requestError) {
      toast.error(getErrorMessage(requestError, "Could not reuse this prompt."));
    } finally {
      setBusyPromptId(null);
    }
  };
  const changeSearch = (value: string) => {
    if (onSearchChange) onSearchChange(value);
    else setLocalSearch(value);
    setPage(1);
  };
  const clearFilters = () => {
    changeSearch("");
    setCategory("All");
    setTag("");
    setSort("newest");
    setPage(1);
  };

  return (
    <section className="mx-auto max-w-7xl">
      <div className="mb-8 flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
        <div>
          <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-violet-200 bg-violet-50 px-3 py-1 text-xs font-semibold text-violet-700 dark:border-violet-900 dark:bg-violet-950/50 dark:text-violet-300">
            <FiTrendingUp size={14} /> COMMUNITY PROMPTS
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-950 dark:text-white">
            Explore prompts
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500 dark:text-slate-400">
            Discover, save, and reuse public prompts shared by the community.
          </p>
        </div>
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300">
          <FiBookOpen size={15} /> Only public prompts are shown
        </div>
      </div>

      <div className="mb-6 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        {externalSearch === undefined && (
          <label className="relative mb-3 block">
            <span className="sr-only">Search public prompts</span>
            <FiSearch
              size={17}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              type="search"
              value={search}
              onChange={(event) => changeSearch(event.target.value)}
              placeholder="Search titles and descriptions"
              className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-3 text-sm text-slate-700 outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            />
          </label>
        )}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-end">
          <label className="sr-only" htmlFor="explore-category">
            Filter by category
          </label>
          <select
            id="explore-category"
            value={category}
            onChange={(event) => {
              setPage(1);
              setCategory(event.target.value as Category | "All");
            }}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <option value="All">All categories</option>
            {CATEGORIES.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
          <label className="sr-only" htmlFor="explore-sort">
            Sort public prompts
          </label>
          <select
            id="explore-sort"
            value={sort}
            onChange={(event) => {
              setPage(1);
              setSort(event.target.value as "newest" | "likes" | "copies");
            }}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <option value="newest">Newest</option>
            <option value="likes">Most liked</option>
            <option value="copies">Most copied</option>
          </select>
        </div>
        {tags.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <span className="mr-1 text-xs font-semibold uppercase tracking-wide text-slate-400">
              Tags
            </span>
            {tags.slice(0, 12).map((item) => (
              <button
                type="button"
                key={item}
                aria-pressed={tag === item}
                onClick={() => {
                  setPage(1);
                  setTag(tag === item ? "" : item);
                }}
                className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                  tag === item
                    ? "border-violet-600 bg-violet-600 text-white"
                    : "border-slate-200 text-slate-600 hover:border-violet-300 hover:text-violet-700 dark:border-slate-700 dark:text-slate-300 dark:hover:border-violet-700"
                }`}
              >
                #{item}
              </button>
            ))}
            {tag && (
              <button
                type="button"
                onClick={() => {
                  setPage(1);
                  setTag("");
                }}
                className="text-xs font-medium text-slate-500 underline"
              >
                Clear tag
              </button>
            )}
          </div>
        )}
      </div>

      {loading ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3" aria-label="Loading public prompts">
          {Array.from({ length: 6 }, (_, index) => (
            <div
              key={index}
              className="h-72 animate-pulse rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
            />
          ))}
        </div>
      ) : error ? (
        <div
          role="alert"
          className="rounded-2xl border border-red-200 bg-red-50 p-6 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/30 dark:text-red-200"
        >
          <p className="font-semibold">We couldn’t load Explore</p>
          <p className="mt-1">{error}</p>
          <button
            type="button"
            onClick={() => setRetryKey((current) => current + 1)}
            className="mt-3 font-semibold underline"
          >
            Try again
          </button>
        </div>
      ) : prompts.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center dark:border-slate-700 dark:bg-slate-900">
          <FiBookOpen className="mx-auto text-slate-400" size={26} />
          <h2 className="mt-4 text-lg font-semibold text-slate-900 dark:text-white">
            No public prompts found
          </h2>
          <p className="mt-2 text-sm text-slate-500">
            Try another search, category, or tag.
          </p>
          <button
            type="button"
            onClick={clearFilters}
            className="mt-4 text-sm font-semibold text-violet-700 hover:text-violet-800 dark:text-violet-300"
          >
            Clear filters
          </button>
        </div>
      ) : (
        <>
          <div className="mb-4 flex items-center justify-between text-sm text-slate-500">
            <p>
              {total} public prompt{total === 1 ? "" : "s"}
            </p>
            <p>
              Page {page} of {pages}
            </p>
          </div>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {prompts.map((prompt) => (
              <CommunityPromptCard
                key={prompt._id}
                prompt={prompt}
                busy={busyPromptId === prompt._id}
                onLike={handleLike}
                onBookmark={handleBookmark}
                onCopy={handleReuse}
              />
            ))}
          </div>
          {pages > 1 && (
            <nav
              aria-label="Explore pages"
              className="mt-7 flex items-center justify-center gap-3"
            >
              <button
                type="button"
                disabled={page === 1}
                onClick={() => setPage((current) => Math.max(1, current - 1))}
                className="rounded-lg border border-slate-200 px-3 py-2 text-sm disabled:opacity-40 dark:border-slate-700"
              >
                Previous
              </button>
              <span className="text-sm text-slate-500">
                Page {page} of {pages}
              </span>
              <button
                type="button"
                disabled={page === pages}
                onClick={() => setPage((current) => Math.min(pages, current + 1))}
                className="rounded-lg border border-slate-200 px-3 py-2 text-sm disabled:opacity-40 dark:border-slate-700"
              >
                Next
              </button>
            </nav>
          )}
        </>
      )}
      <div className="mt-8 text-center text-sm text-slate-500">
        {user ? (
          <Link to="/community/saved" className="font-semibold text-violet-700 dark:text-violet-300">
            View saved community prompts
          </Link>
        ) : (
          <Link to="/login" state={{ from: location.pathname }} className="font-semibold text-violet-700 dark:text-violet-300">
            Sign in to save prompts and interact
          </Link>
        )}
      </div>
    </section>
  );
}
