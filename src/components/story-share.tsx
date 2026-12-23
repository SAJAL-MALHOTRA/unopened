"use client";

import { useEffect, useId, useMemo, useState } from "react";
import { renderStoryCard, shareStoryCard } from "@/lib/exports";
import { type Occasion } from "@/lib/model";
import { buildStoryCardData } from "@/lib/story";

export type StoryShareProps = {
  slug: string;
  ownerName: string;
  occasion: Occasion;
  revealAt?: string;
  openingDate?: string;
  timezone: string;
  giftCount?: number;
};

export function StoryShare({
  slug,
  ownerName,
  occasion,
  revealAt,
  openingDate,
  timezone,
  giftCount = 0,
}: StoryShareProps) {
  const linkId = useId();
  const [origin, setOrigin] = useState("https://unopened-six.vercel.app");
  const [previewUrl, setPreviewUrl] = useState("");
  const [blob, setBlob] = useState<Blob | null>(null);
  const [rendering, setRendering] = useState(true);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (typeof window !== "undefined" && window.location.origin) {
      setOrigin(window.location.origin);
    }
  }, []);

  const data = useMemo(
    () =>
      buildStoryCardData({
        slug,
        ownerName,
        occasion,
        revealAt,
        openingDate,
        timezone,
        giftCount,
        origin,
      }),
    [slug, ownerName, occasion, revealAt, openingDate, timezone, giftCount, origin],
  );

  useEffect(() => {
    let active = true;
    let objectUrl = "";
    setRendering(true);
    setError("");
    void renderStoryCard(data)
      .then((rendered) => {
        if (!active) return;
        objectUrl = URL.createObjectURL(rendered);
        setBlob(rendered);
        setPreviewUrl(objectUrl);
      })
      .catch((err) => {
        if (!active) return;
        setBlob(null);
        setPreviewUrl("");
        setError((err as Error).message || "Couldn't render the Story preview.");
      })
      .finally(() => {
        if (active) setRendering(false);
      });
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [data]);

  async function handleCopyPublicLink() {
    setError("");
    try {
      await navigator.clipboard.writeText(data.publicUrl);
      setStatus("Public link copied. Paste it as a Link Sticker in Instagram Story.");
    } catch {
      setStatus("Select the public link below and copy it.");
    }
  }

  async function handleExport(downloadOnly: boolean) {
    setBusy(true);
    setError("");
    try {
      const outcome = await shareStoryCard(data, blob, downloadOnly);
      if (outcome === "shared") {
        setStatus("Story image shared. Paste your public link as a Link Sticker.");
      } else if (outcome === "downloaded") {
        setStatus("Story PNG downloaded. Upload it to Instagram Story and add your public link.");
      }
    } catch (err) {
      setError((err as Error).message || "Couldn't export the Story image.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div data-pin="story-share" className="story-share">
      <span data-pin="story-kicker" className="section-kicker story-kicker">
        Instagram Story preview
      </span>
      <div data-pin="story-layout" className="story-layout">
        <div data-pin="story-preview-frame" className="story-frame">
          <div data-pin="story-preview-chrome" className="story-chrome" aria-hidden="true">
            <span data-pin="story-progress-bar" className="story-progress" />
          </div>
          {previewUrl ? (
            <img
              data-pin="story-preview-image"
              className="story-preview-img"
              src={previewUrl}
              alt={`Instagram Story preview for ${data.headline}`}
            />
          ) : (
            <div data-pin="story-preview-placeholder" className="story-placeholder">
              <span data-pin="story-placeholder-label">
                {rendering ? "Rendering Story card…" : data.headline}
              </span>
            </div>
          )}
        </div>
        <div data-pin="story-actions" className="story-actions">
          <p data-pin="story-guide" className="story-guide">
            Share this personalized 9:16 card to Instagram Story, then paste your public link as a
            Link Sticker.
          </p>
          <button
            data-pin="share-story-image"
            type="button"
            className="primary full"
            disabled={busy || rendering}
            onClick={() => void handleExport(false)}
          >
            {busy ? "Preparing…" : "Share to Story"}
          </button>
          <button
            data-pin="download-story-image"
            type="button"
            className="secondary full"
            disabled={busy || rendering}
            onClick={() => void handleExport(true)}
          >
            Download Story PNG
          </button>
          <button
            data-pin="copy-public-link"
            type="button"
            className="secondary full"
            onClick={() => void handleCopyPublicLink()}
          >
            Copy public link
          </button>
        </div>
      </div>
      <div data-pin="story-public-box" className="story-public-box">
        <label data-pin="public-link-label" htmlFor={linkId} className="form-label">
          Public tree link
        </label>
        <input
          data-pin="public-link-field"
          id={linkId}
          className="link-field"
          readOnly
          value={data.publicUrl}
          onFocus={(event) => event.currentTarget.select()}
        />
        {status && (
          <p data-pin="story-status" role="status" className="muted story-status">
            {status}
          </p>
        )}
        {error && (
          <p data-pin="story-error" role="alert" className="notice">
            {error}
          </p>
        )}
        <p data-pin="story-privacy-note" className="muted story-privacy-note">
          Public link only — your private key and messages are never included in this export.
        </p>
      </div>
    </div>
  );
}
