import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import CommunityLayout from "../components/community/CommunityLayout";
import CommunityPromptCard from "../components/community/CommunityPromptCard";
import { getCreatorProfile, getCreatorPrompts } from "../services/communityApi";
import type { CommunityCreatorProfile, CommunityPrompt } from "../types/community";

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
    : "Creator profile could not be loaded.";

export default function CreatorProfilePage() {
  const { creatorId = "" } = useParams();
  const [profile, setProfile] = useState<CommunityCreatorProfile | null>(null);
  const [prompts, setPrompts] = useState<CommunityPrompt[]>([]);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [loadedKey, setLoadedKey] = useState("");
  const [requestError, setRequestError] = useState<{ key: string; message: string } | null>(null);
  const requestKey = `${creatorId}:${page}`;
  const loading = loadedKey !== requestKey;
  const error = requestError?.key === requestKey ? requestError.message : null;

  useEffect(() => {
    let active = true;
    Promise.all([
      getCreatorProfile(creatorId),
      getCreatorPrompts(creatorId, { page, limit: 9 }),
    ])
      .then(([creatorProfile, promptPage]) => {
        if (!active) return;
        setProfile(creatorProfile);
        setPrompts(promptPage.prompts);
        setPages(promptPage.pages);
      })
      .catch((requestError: unknown) => {
        if (active) {
          setRequestError({ key: requestKey, message: getErrorMessage(requestError) });
        }
      })
      .finally(() => {
        if (active) setLoadedKey(requestKey);
      });
    return () => {
      active = false;
    };
  }, [creatorId, page, requestKey]);

  return (
    <CommunityLayout>
      {loading ? (
        <div role="status" className="animate-pulse rounded-2xl bg-white p-8 dark:bg-slate-900">
          Loading creator profile…
        </div>
      ) : error || !profile ? (
        <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-6 text-red-800 dark:border-red-900 dark:bg-red-950/30 dark:text-red-200">
          {error || "Creator profile not found."}
        </div>
      ) : (
        <>
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-8">
            <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
              <div className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl bg-violet-100 text-2xl font-bold text-violet-700 dark:bg-violet-950 dark:text-violet-200">
                {profile.creator.name.trim().charAt(0).toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold uppercase tracking-widest text-violet-600 dark:text-violet-300">Prompt creator</p>
                <h1 className="mt-1 text-3xl font-bold tracking-tight">{profile.creator.name}</h1>
                <p className="mt-2 text-sm text-slate-500">
                  Member since {new Date(profile.creator.createdAt).toLocaleDateString(undefined, { year: "numeric", month: "long" })}
                </p>
              </div>
              <dl className="grid grid-cols-3 gap-3 text-center">
                <div className="rounded-xl bg-slate-50 px-3 py-3 dark:bg-slate-800">
                  <dt className="text-xs text-slate-500">Prompts</dt>
                  <dd className="mt-1 font-bold">{profile.stats.promptCount}</dd>
                </div>
                <div className="rounded-xl bg-slate-50 px-3 py-3 dark:bg-slate-800">
                  <dt className="text-xs text-slate-500">Likes</dt>
                  <dd className="mt-1 font-bold">{profile.stats.likeCount}</dd>
                </div>
                <div className="rounded-xl bg-slate-50 px-3 py-3 dark:bg-slate-800">
                  <dt className="text-xs text-slate-500">Uses</dt>
                  <dd className="mt-1 font-bold">{profile.stats.copyCount}</dd>
                </div>
              </dl>
            </div>
          </section>
          <div className="mb-4 mt-8 flex items-center justify-between">
            <h2 className="text-xl font-bold">Public prompts</h2>
            <Link to="/community" className="text-sm font-semibold text-violet-700 dark:text-violet-300">Explore all</Link>
          </div>
          {prompts.length ? (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {prompts.map((prompt) => (
                <CommunityPromptCard key={prompt._id} prompt={prompt} showActions={false} />
              ))}
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900">
              This creator has no public prompts yet.
            </div>
          )}
          {pages > 1 && (
            <nav aria-label="Creator prompt pages" className="mt-7 flex items-center justify-center gap-3">
              <button type="button" disabled={page === 1} onClick={() => setPage((current) => current - 1)} className="rounded-lg border border-slate-200 px-3 py-2 text-sm disabled:opacity-40 dark:border-slate-700">Previous</button>
              <span className="text-sm text-slate-500">Page {page} of {pages}</span>
              <button type="button" disabled={page === pages} onClick={() => setPage((current) => current + 1)} className="rounded-lg border border-slate-200 px-3 py-2 text-sm disabled:opacity-40 dark:border-slate-700">Next</button>
            </nav>
          )}
        </>
      )}
    </CommunityLayout>
  );
}
