import { useEffect, useState } from "react";
import { idbGet } from "./db";
import { downloadAll, fetchRemoteVersion, clearImages } from "./sync";

function formatDate(iso) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

function formatBytes(n) {
  if (!n) return "0 MB";
  return n > 1024 ** 3 ? `${(n / 1024 ** 3).toFixed(1)} GB` : `${Math.round(n / 1024 ** 2)} MB`;
}

export default function OfflineData({ firstRun = false }) {
  const [meta, setMeta] = useState(undefined);
  const [remote, setRemote] = useState(undefined); // undefined = checking, null = unreachable
  const [usage, setUsage] = useState(null);
  const [progress, setProgress] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    idbGet("meta").then((m) => setMeta(m || null));
    fetchRemoteVersion().then(setRemote).catch(() => setRemote(null));
    navigator.storage?.estimate?.().then(setUsage).catch(() => {});
  }, []);

  const hasData = !!meta;
  const newer = hasData && remote && remote.exportedAt > meta.exportedAt;
  const busy = !!progress;

  const run = async ({ redownloadImages = false } = {}) => {
    if (hasData && !window.confirm(
      "This replaces the decks and collection on this phone with the latest published version. " +
      "Any changes you made on this phone will be lost. Continue?"
    )) return;
    setError(null);
    setProgress({ phase: "data" });
    try {
      if (redownloadImages) await clearImages();
      await downloadAll(setProgress);
      window.location.reload();
    } catch (err) {
      setError(err.message || String(err));
      setProgress(null);
    }
  };

  let progressLabel = null;
  let fraction = 0;
  if (progress?.phase === "data") progressLabel = "Downloading decks and collection…";
  if (progress?.phase === "images") {
    progressLabel = `Downloading card images… ${progress.done} / ${progress.total}`;
    fraction = progress.total ? progress.done / progress.total : 0;
  }
  if (progress?.phase === "saving") { progressLabel = "Saving…"; fraction = 1; }

  return (
    <div className={firstRun ? "min-h-screen bg-white p-4 md:p-8" : ""}>
      <div className="max-w-lg space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-black">Offline data</h1>
          <p className="text-gray-500 text-sm mt-1">
            {firstRun
              ? "Download your decks, collection and card images once so the app works without a connection."
              : "Everything on this phone works offline. Changes you make here stay on this phone."}
          </p>
        </div>

        {hasData && (
          <dl className="text-sm grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
            <dt className="text-gray-400">Published</dt><dd className="text-black">{formatDate(meta.exportedAt)}</dd>
            <dt className="text-gray-400">Downloaded</dt><dd className="text-black">{formatDate(meta.downloadedAt)}</dd>
            <dt className="text-gray-400">Contents</dt>
            <dd className="text-black">{meta.decks} decks · {meta.collection} collection entries · {meta.images} images</dd>
            {usage && (<><dt className="text-gray-400">Storage</dt><dd className="text-black">{formatBytes(usage.usage)} used</dd></>)}
          </dl>
        )}

        {hasData && meta.imagesFailed > 0 && !busy && (
          <p className="text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded-md p-3">
            {meta.imagesFailed} images didn't download. Tap Update while connected to fetch just those.
          </p>
        )}

        <p className="text-sm">
          {remote === undefined && <span className="text-gray-400">Checking for published data…</span>}
          {remote === null && <span className="text-gray-500">Can't reach the site right now{hasData ? " — using the data on this phone." : "."}</span>}
          {remote && !hasData && <span className="text-gray-600">Published {formatDate(remote.exportedAt)}, about {formatBytes(remote.bytes)}. Use Wi-Fi if you can.</span>}
          {remote && hasData && (newer
            ? <span className="text-black font-medium">Newer data published {formatDate(remote.exportedAt)}.</span>
            : <span className="text-gray-500">Up to date.</span>)}
        </p>

        {progressLabel && (
          <div className="space-y-2">
            <p className="text-sm text-gray-600">{progressLabel}</p>
            <div className="h-2 bg-gray-100 rounded overflow-hidden">
              <div className="h-full bg-black transition-all" style={{ width: `${Math.round(fraction * 100)}%` }} />
            </div>
            <p className="text-xs text-gray-400">Keep this screen open until it finishes.</p>
          </div>
        )}

        {error && <p className="text-sm text-red-600">{error}</p>}

        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => run()}
            disabled={busy || !remote}
            className="bg-black hover:bg-gray-800 text-white px-4 py-2 rounded-md text-sm font-medium transition-colors disabled:opacity-40"
          >
            {hasData ? "Update" : "Download for offline"}
          </button>
          {hasData && (
            <button
              onClick={() => run({ redownloadImages: true })}
              disabled={busy || !remote}
              className="border border-gray-300 hover:border-black text-black px-4 py-2 rounded-md text-sm transition-colors disabled:opacity-40"
            >
              Update and re-download all images
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
