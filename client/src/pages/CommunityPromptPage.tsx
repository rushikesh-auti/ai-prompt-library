import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import toast from "react-hot-toast";
import { FiBookmark, FiCopy, FiHeart, FiFlag } from "react-icons/fi";
import CommunityLayout from "../components/community/CommunityLayout";
import {
  copyCommunityPrompt,
  createCommunityComment,
  deleteCommunityComment,
  getCommunityComments,
  getCommunityPrompt,
  reportCommunityPrompt,
  setCommunityBookmark,
  setCommunityLike,
  setCommunityRating,
  updateCommunityComment,
} from "../services/communityApi";
import { useAppSelector } from "../store/hooks";
import type { CommunityComment, CommunityPrompt } from "../types/community";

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

export default function CommunityPromptPage() {
  const { promptId = "" } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAppSelector((state) => state.auth);
  const [prompt, setPrompt] = useState<CommunityPrompt | null>(null);
  const [comments, setComments] = useState<CommunityComment[]>([]);
  const [loadedPromptId, setLoadedPromptId] = useState("");
  const [requestError, setRequestError] = useState<{ key: string; message: string } | null>(null);
  const [commentError, setCommentError] = useState<string | null>(null);
  const [commentText, setCommentText] = useState("");
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [editText, setEditText] = useState("");
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState("inappropriate");
  const [reportDetails, setReportDetails] = useState("");
  const [busy, setBusy] = useState(false);
  const loading = loadedPromptId !== promptId;
  const error = requestError?.key === promptId ? requestError.message : null;

  useEffect(() => {
    let active = true;
    getCommunityPrompt(promptId)
      .then((result) => {
        if (active) setPrompt(result);
      })
      .catch((requestError: unknown) => {
        if (active) {
          setRequestError({
            key: promptId,
            message: getErrorMessage(requestError, "This public prompt could not be loaded."),
          });
        }
      })
      .finally(() => {
        if (active) setLoadedPromptId(promptId);
      });
    getCommunityComments(promptId)
      .then((result) => {
        if (!active) return;
        setComments(result.comments);
        setCommentError(null);
      })
      .catch((requestError: unknown) => {
        if (active) {
          setCommentError(getErrorMessage(requestError, "Comments could not be loaded."));
        }
      });
    return () => {
      active = false;
    };
  }, [promptId]);

  const requireUser = () => {
    if (user) return true;
    toast.error("Sign in to interact with community prompts");
    navigate("/login", {
      state: { from: `${location.pathname}${location.search}` },
    });
    return false;
  };
  const handleLike = async () => {
    if (!prompt || !requireUser()) return;
    setBusy(true);
    try {
      const result = await setCommunityLike(prompt._id, !prompt.likedByMe);
      setPrompt((current) =>
        current
          ? {
              ...current,
              likedByMe: result.liked ?? !current.likedByMe,
              likeCount: result.likeCount,
            }
          : current,
      );
    } catch (requestError) {
      toast.error(getErrorMessage(requestError, "Could not update the like."));
    } finally {
      setBusy(false);
    }
  };
  const handleBookmark = async () => {
    if (!prompt || !requireUser()) return;
    setBusy(true);
    try {
      const result = await setCommunityBookmark(
        prompt._id,
        !prompt.bookmarkedByMe,
      );
      setPrompt((current) =>
        current
          ? {
              ...current,
              bookmarkedByMe: result.bookmarked ?? !current.bookmarkedByMe,
            }
          : current,
      );
      toast.success(prompt.bookmarkedByMe ? "Bookmark removed" : "Prompt saved");
    } catch (requestError) {
      toast.error(getErrorMessage(requestError, "Could not update the bookmark."));
    } finally {
      setBusy(false);
    }
  };
  const handleReuse = async () => {
    if (!prompt || !requireUser()) return;
    setBusy(true);
    try {
      await copyCommunityPrompt(prompt._id);
      setPrompt((current) =>
        current ? { ...current, copyCount: current.copyCount + 1 } : current,
      );
      toast.success("Prompt copied to your private library");
    } catch (requestError) {
      toast.error(getErrorMessage(requestError, "Could not reuse this prompt."));
    } finally {
      setBusy(false);
    }
  };
  const handleClipboardCopy = async () => {
    if (!prompt) return;
    try {
      await navigator.clipboard.writeText(prompt.content);
      toast.success("Prompt copied to clipboard");
    } catch {
      toast.error("Clipboard access is unavailable in this browser");
    }
  };
  const handleRating = async (rating: number) => {
    if (!prompt || !requireUser()) return;
    setBusy(true);
    try {
      const result = await setCommunityRating(prompt._id, rating);
      setPrompt((current) =>
        current
          ? { ...current, myRating: result.rating, ratings: result.summary }
          : current,
      );
      toast.success("Your rating was saved");
    } catch (requestError) {
      toast.error(getErrorMessage(requestError, "Could not save your rating."));
    } finally {
      setBusy(false);
    }
  };
  const handleCommentSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!prompt || !requireUser()) return;
    setBusy(true);
    try {
      const comment = await createCommunityComment(prompt._id, commentText);
      setComments((current) => [comment, ...current]);
      setCommentText("");
      toast.success("Comment added");
    } catch (requestError) {
      toast.error(getErrorMessage(requestError, "Could not add your comment."));
    } finally {
      setBusy(false);
    }
  };
  const handleCommentUpdate = async (commentId: string) => {
    if (!prompt) return;
    setBusy(true);
    try {
      const comment = await updateCommunityComment(
        prompt._id,
        commentId,
        editText,
      );
      setComments((current) =>
        current.map((item) => (item._id === commentId ? comment : item)),
      );
      setEditingCommentId(null);
      toast.success("Comment updated");
    } catch (requestError) {
      toast.error(getErrorMessage(requestError, "Could not update your comment."));
    } finally {
      setBusy(false);
    }
  };
  const handleCommentDelete = async (commentId: string) => {
    if (!prompt || !window.confirm("Delete your comment?")) return;
    setBusy(true);
    try {
      await deleteCommunityComment(prompt._id, commentId);
      setComments((current) => current.filter((item) => item._id !== commentId));
      toast.success("Comment deleted");
    } catch (requestError) {
      toast.error(getErrorMessage(requestError, "Could not delete your comment."));
    } finally {
      setBusy(false);
    }
  };
  const handleReport = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!prompt || !requireUser()) return;
    setBusy(true);
    try {
      await reportCommunityPrompt(prompt._id, {
        reason: reportReason,
        details: reportDetails,
      });
      setReportOpen(false);
      setReportDetails("");
      toast.success("Thank you. Your report was submitted for review.");
    } catch (requestError) {
      toast.error(getErrorMessage(requestError, "Could not submit the report."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <CommunityLayout>
      {loading ? (
        <div role="status" className="animate-pulse rounded-2xl bg-white p-8 dark:bg-slate-900">
          Loading public prompt…
        </div>
      ) : error || !prompt ? (
        <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-6 text-red-800 dark:border-red-900 dark:bg-red-950/30 dark:text-red-200">
          {error || "This public prompt is unavailable."}
          <div className="mt-4"><Link to="/community" className="font-semibold underline">Back to Explore</Link></div>
        </div>
      ) : (
        <article className="mx-auto max-w-4xl">
          <div className="mb-5 flex flex-wrap items-center gap-2 text-sm text-slate-500">
            <Link to="/community" className="hover:text-violet-700 dark:hover:text-violet-300">Explore</Link>
            <span>/</span><span>{prompt.category}</span>
          </div>
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="rounded-full bg-violet-50 px-3 py-1 text-xs font-semibold text-violet-700 dark:bg-violet-950/50 dark:text-violet-300">
                {prompt.category}
              </span>
              <span className="text-sm text-slate-500">
                Published {new Date(prompt.publishedAt || prompt.createdAt).toLocaleDateString()}
              </span>
            </div>
            <h1 className="mt-4 text-3xl font-bold tracking-tight text-slate-950 dark:text-white">{prompt.title}</h1>
            {prompt.description && <p className="mt-3 text-base leading-7 text-slate-600 dark:text-slate-300">{prompt.description}</p>}
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-y border-slate-100 py-4 dark:border-slate-800">
              <div>
                {prompt.creator ? (
                  <Link to={`/creators/${prompt.creator._id}`} className="font-semibold text-violet-700 hover:text-violet-800 dark:text-violet-300">
                    {prompt.creator.name}
                  </Link>
                ) : <span className="font-semibold text-slate-700 dark:text-slate-200">Curated library</span>}
                <p className="mt-1 text-xs text-slate-500">{prompt.likeCount} likes · {prompt.copyCount} uses</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={handleLike} disabled={busy} aria-pressed={prompt.likedByMe} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:hover:bg-slate-800">
                  <FiHeart size={15} /> {prompt.likedByMe ? "Liked" : "Like"}
                </button>
                <button type="button" onClick={handleBookmark} disabled={busy} aria-pressed={prompt.bookmarkedByMe} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:hover:bg-slate-800">
                  <FiBookmark size={15} /> {prompt.bookmarkedByMe ? "Saved" : "Save"}
                </button>
                <button type="button" onClick={handleClipboardCopy} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800">
                  <FiCopy size={15} /> Copy text
                </button>
                <button type="button" onClick={handleReuse} disabled={busy} className="rounded-lg bg-violet-600 px-3 py-2 text-sm font-semibold text-white hover:bg-violet-700 disabled:opacity-50">
                  Add to my library
                </button>
              </div>
            </div>
            <pre className="mt-6 whitespace-pre-wrap break-words rounded-xl border border-slate-200 bg-slate-50 p-5 text-sm leading-7 text-slate-800 dark:border-slate-700 dark:bg-slate-950/50 dark:text-slate-100">
              {prompt.content}
            </pre>
            {prompt.tags.length > 0 && <div className="mt-5 flex flex-wrap gap-2">{prompt.tags.map((tag) => <span key={tag} className="rounded-md border border-slate-200 px-2.5 py-1 text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">#{tag}</span>)}</div>}
            <div className="mt-6 rounded-xl border border-slate-200 p-4 dark:border-slate-700">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-semibold">Rate this prompt</h2>
                  <p className="mt-1 text-xs text-slate-500">
                    {prompt.ratings?.average == null ? "No ratings yet" : `${prompt.ratings.average} / 5`}
                    {prompt.ratings?.count ? ` · ${prompt.ratings.count} rating${prompt.ratings.count === 1 ? "" : "s"}` : ""}
                  </p>
                </div>
                <div role="group" aria-label="Rate prompt from 1 to 5" className="flex gap-1">
                  {[1, 2, 3, 4, 5].map((rating) => (
                    <button key={rating} type="button" onClick={() => void handleRating(rating)} disabled={busy} aria-label={`${rating} star${rating > 1 ? "s" : ""}`} aria-pressed={prompt.myRating === rating} className={`rounded-md px-2 py-1 text-sm font-bold disabled:opacity-50 ${prompt.myRating != null && rating <= prompt.myRating ? "text-amber-500" : "text-slate-400 hover:text-amber-500"}`}>
                      ★
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <div className="mt-5">
              <button type="button" onClick={() => setReportOpen((current) => !current)} className="inline-flex items-center gap-2 text-sm text-slate-500 hover:text-red-600 dark:text-slate-400">
                <FiFlag size={14} /> Report prompt
              </button>
              {reportOpen && <form onSubmit={handleReport} className="mt-3 grid gap-3 rounded-xl border border-slate-200 p-4 dark:border-slate-700">
                <label className="text-sm font-medium">Reason
                  <select value={reportReason} onChange={(event) => setReportReason(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 bg-white p-2 text-sm dark:border-slate-700 dark:bg-slate-800">
                    <option value="spam">Spam</option><option value="inappropriate">Inappropriate content</option><option value="copyright">Copyright concern</option><option value="misleading">Misleading</option><option value="other">Other</option>
                  </select>
                </label>
                <label className="text-sm font-medium">Additional details
                  <textarea value={reportDetails} onChange={(event) => setReportDetails(event.target.value)} maxLength={1000} rows={3} className="mt-1 w-full rounded-lg border border-slate-200 bg-white p-2 text-sm dark:border-slate-700 dark:bg-slate-800" />
                </label>
                <button type="submit" disabled={busy} className="justify-self-start rounded-lg bg-red-600 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">Submit report</button>
              </form>}
            </div>
          </section>

          <section className="mt-7 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 sm:p-7">
            <h2 className="text-xl font-bold">Community comments</h2>
            {user ? (
              <form onSubmit={handleCommentSubmit} className="mt-4">
                <label htmlFor="community-comment" className="sr-only">Write a comment</label>
                <textarea id="community-comment" required minLength={1} maxLength={2000} value={commentText} onChange={(event) => setCommentText(event.target.value)} rows={3} placeholder="Share a helpful thought…" className="w-full rounded-xl border border-slate-200 bg-white p-3 text-sm outline-none focus:border-violet-400 dark:border-slate-700 dark:bg-slate-800" />
                <button type="submit" disabled={busy || !commentText.trim()} className="mt-2 rounded-lg bg-violet-600 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-700 disabled:opacity-50">Add comment</button>
              </form>
            ) : <p className="mt-3 text-sm text-slate-500"><Link to="/login" state={{ from: location.pathname }} className="font-semibold text-violet-700 dark:text-violet-300">Sign in</Link> to comment, rate, save, or report.</p>}
            {commentError && <p role="alert" className="mt-4 text-sm text-red-600">{commentError}</p>}
            <div className="mt-5 divide-y divide-slate-100 dark:divide-slate-800">
              {comments.map((comment) => {
                const ownComment = user?.id === comment.author._id;
                return <article key={comment._id} className="py-4 first:pt-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-semibold">{comment.author.name}</p>
                    <time className="text-xs text-slate-400" dateTime={comment.createdAt}>{new Date(comment.createdAt).toLocaleString()}</time>
                  </div>
                  {editingCommentId === comment._id ? (
                    <div className="mt-2">
                      <textarea value={editText} onChange={(event) => setEditText(event.target.value)} maxLength={2000} rows={3} className="w-full rounded-lg border border-slate-200 bg-white p-2 text-sm dark:border-slate-700 dark:bg-slate-800" />
                      <div className="mt-2 flex gap-2">
                        <button type="button" onClick={() => void handleCommentUpdate(comment._id)} disabled={busy || !editText.trim()} className="rounded-md bg-violet-600 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50">Save</button>
                        <button type="button" onClick={() => setEditingCommentId(null)} className="rounded-md border border-slate-200 px-3 py-1.5 text-xs dark:border-slate-700">Cancel</button>
                      </div>
                    </div>
                  ) : <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-600 dark:text-slate-300">{comment.content}</p>}
                  {ownComment && editingCommentId !== comment._id && <div className="mt-2 flex gap-3 text-xs">
                    <button type="button" onClick={() => { setEditingCommentId(comment._id); setEditText(comment.content); }} className="font-medium text-violet-700 dark:text-violet-300">Edit</button>
                    <button type="button" onClick={() => void handleCommentDelete(comment._id)} disabled={busy} className="font-medium text-red-600">Delete</button>
                  </div>}
                </article>;
              })}
              {comments.length === 0 && !commentError && <p className="py-5 text-sm text-slate-500">No comments yet. Start the conversation.</p>}
            </div>
          </section>
        </article>
      )}
    </CommunityLayout>
  );
}
