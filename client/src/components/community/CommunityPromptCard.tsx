import { Link } from "react-router-dom";
import { FiBookmark, FiCopy, FiHeart } from "react-icons/fi";
import type { CommunityPrompt } from "../../types/community";

interface CommunityPromptCardProps {
  prompt: CommunityPrompt;
  busy?: boolean;
  showActions?: boolean;
  onLike?: (prompt: CommunityPrompt) => void;
  onBookmark?: (prompt: CommunityPrompt) => void;
  onCopy?: (prompt: CommunityPrompt) => void;
}

export default function CommunityPromptCard({
  prompt,
  busy = false,
  showActions = true,
  onLike,
  onBookmark,
  onCopy,
}: CommunityPromptCardProps) {
  const creatorName = prompt.creator?.name || "Curated library";
  const publishedAt = prompt.publishedAt || prompt.createdAt;

  return (
    <article className="flex h-full flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-violet-200 hover:shadow-lg dark:border-slate-800 dark:bg-slate-900 dark:hover:border-violet-900">
      <div className="flex items-center justify-between gap-2">
        <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
          {prompt.category}
        </span>
        <span className="text-xs text-slate-400">
          {new Date(publishedAt).toLocaleDateString()}
        </span>
      </div>
      <h2 className="mt-4 text-lg font-semibold leading-6 text-slate-900 dark:text-white">
        <Link
          to={`/community/prompts/${prompt._id}`}
          className="hover:text-violet-700 dark:hover:text-violet-300"
        >
          {prompt.title}
        </Link>
      </h2>
      {prompt.description && (
        <p className="mt-2 line-clamp-2 text-sm leading-6 text-slate-500 dark:text-slate-400">
          {prompt.description}
        </p>
      )}
      <div className="mt-4 flex-1 rounded-xl bg-slate-50 p-4 dark:bg-slate-800/70">
        <p className="line-clamp-5 whitespace-pre-wrap text-sm leading-6 text-slate-700 dark:text-slate-200">
          {prompt.content}
        </p>
      </div>
      <div className="mt-4 flex flex-wrap gap-1.5">
        {prompt.tags.slice(0, 4).map((tag) => (
          <span
            key={tag}
            className="rounded-md border border-slate-200 px-2 py-1 text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400"
          >
            #{tag}
          </span>
        ))}
      </div>
      <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
        {prompt.creator ? (
          <Link
            to={`/creators/${prompt.creator._id}`}
            className="truncate text-xs font-medium text-slate-500 hover:text-violet-700 dark:text-slate-400 dark:hover:text-violet-300"
          >
            By {creatorName}
          </Link>
        ) : (
          <span className="truncate text-xs font-medium text-slate-500 dark:text-slate-400">
            {creatorName}
          </span>
        )}
        <div className="flex shrink-0 items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
          <span className="inline-flex items-center gap-1" aria-label={`${prompt.likeCount} likes`}>
            <FiHeart size={13} /> {prompt.likeCount}
          </span>
          <span aria-label={`${prompt.copyCount} copies`}>{prompt.copyCount} copies</span>
        </div>
      </div>
      {showActions ? <div className="mt-3 flex gap-2">
        <button
          type="button"
          onClick={() => onLike?.(prompt)}
          disabled={busy}
          aria-pressed={prompt.likedByMe}
          className={`inline-flex flex-1 items-center justify-center gap-2 rounded-lg border px-2 py-2 text-xs font-semibold transition disabled:opacity-50 ${
            prompt.likedByMe
              ? "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-300"
              : "border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          }`}
        >
          <FiHeart size={14} /> {prompt.likedByMe ? "Liked" : "Like"}
        </button>
        <button
          type="button"
          onClick={() => onBookmark?.(prompt)}
          disabled={busy}
          aria-pressed={prompt.bookmarkedByMe}
          aria-label={prompt.bookmarkedByMe ? "Remove bookmark" : "Bookmark prompt"}
          className="inline-flex items-center justify-center rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-600 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
        >
          <FiBookmark size={14} fill={prompt.bookmarkedByMe ? "currentColor" : "none"} />
        </button>
        <button
          type="button"
          onClick={() => onCopy?.(prompt)}
          disabled={busy}
          className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-violet-600 px-2 py-2 text-xs font-semibold text-white transition hover:bg-violet-700 disabled:opacity-50"
        >
          <FiCopy size={14} /> Reuse
        </button>
      </div> : (
        <Link
          to={`/community/prompts/${prompt._id}`}
          className="mt-3 inline-flex items-center justify-center rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
        >
          View prompt
        </Link>
      )}
    </article>
  );
}
