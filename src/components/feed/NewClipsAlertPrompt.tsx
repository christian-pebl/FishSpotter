"use client";

/**
 * "Be first on the next batch": the new-clip alert, offered once at a win
 * (8 Dec 2026). When and why: src/lib/new-clips-prompt.ts. Who: the feed page
 * passes `eligible`, true only for someone the new-clip cron could mail.
 *
 * PECR Reg. 22: the box starts unticked and nothing is saved until the
 * spotter ticks it. Closing the dialog, by button, Escape or backdrop, saves
 * nothing and never asks again on this device.
 */

import { useEffect, useRef, useState } from "react";
import { useModalFocus, MODAL_OPEN_ATTR } from "@/lib/useModalFocus";
import {
  ID_SAVED_EVENT,
  NEW_CLIPS_PROMPT_DELAY_MS,
  markPromptShown,
  promptAlreadyShown,
  promptMoment,
  type IdSavedDetail,
  type PromptMoment,
} from "@/lib/new-clips-prompt";

export interface NewClipsAlertPromptProps {
  /** Server-decided: may this spotter be asked at all. */
  eligible: boolean;
  userId: string;
}

function anotherDialogOpen(): boolean {
  return (
    document.documentElement.hasAttribute(MODAL_OPEN_ATTR) ||
    document.querySelector('[aria-modal="true"]') !== null
  );
}

export function NewClipsAlertPrompt({ eligible, userId }: NewClipsAlertPromptProps) {
  const [moment, setMoment] = useState<PromptMoment | null>(null);
  const [optIn, setOptIn] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const dialogRef = useRef<HTMLDivElement>(null);
  // Once opted in from here, this page must never offer it again, even though
  // `eligible` stays true until the next server render.
  const done = useRef(false);

  useEffect(() => {
    if (!eligible) return;
    let timer: number | undefined;
    function onIdSaved(e: Event) {
      if (done.current || timer !== undefined) return;
      const detail = (e as CustomEvent<IdSavedDetail>).detail;
      const m = detail ? promptMoment(detail) : null;
      if (!m || promptAlreadyShown(userId)) return;
      timer = window.setTimeout(() => {
        timer = undefined;
        // Never stack on the age question, the guest prompt or the tour. The
        // next win gets another chance, because nothing has been shown yet.
        if (done.current || promptAlreadyShown(userId) || anotherDialogOpen()) return;
        markPromptShown(userId);
        done.current = true;
        setMoment(m);
      }, NEW_CLIPS_PROMPT_DELAY_MS);
    }
    window.addEventListener(ID_SAVED_EVENT, onIdSaved);
    return () => {
      window.removeEventListener(ID_SAVED_EVENT, onIdSaved);
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, [eligible, userId]);

  const open = moment !== null;
  const close = () => setMoment(null);
  useModalFocus(open, dialogRef, close);

  const toggle = async (next: boolean) => {
    setOptIn(next);
    setSaving(true);
    setError("");
    try {
      const res = await fetch("/api/account/new-clips", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ newClipsOptIn: next }),
      });
      if (!res.ok) throw new Error(String(res.status));
    } catch {
      // Never claim a preference the server did not take.
      setOptIn(!next);
      setError("That did not save. You can switch it on in account settings.");
    } finally {
      setSaving(false);
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-navy-900/60 p-4 backdrop-blur-sm sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-clips-alert-title"
      aria-describedby="new-clips-alert-body"
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div ref={dialogRef} className="pebl-surface w-full max-w-sm rounded-card p-6 shadow-panel">
        <p className="pebl-eyebrow text-xs">
          {moment === "first-sighting" ? "First Sighting" : "Nice spotting"}
        </p>
        <h2
          id="new-clips-alert-title"
          className="mt-1 font-brand-heading text-2xl font-bold text-navy-900"
        >
          {moment === "first-sighting" ? "You got there first" : "Be first on the next batch"}
        </h2>
        <p id="new-clips-alert-body" className="mt-1.5 text-sm text-navy-900/70">
          More footage from the farms is on its way. The first spotters on a new clip earn the
          most Pebbles, and a clip settles once three of you agree. We can email you the day
          new clips are added.
        </p>

        <label className="mt-4 flex min-h-[44px] cursor-pointer items-start gap-3 rounded-modal border border-teal-500/30 bg-teal-500/5 p-3 text-left text-sm">
          <input
            type="checkbox"
            checked={optIn}
            disabled={saving}
            onChange={(e) => void toggle(e.target.checked)}
            className="mt-0.5 h-5 w-5 shrink-0 rounded border-navy-900/20"
          />
          <span>
            <span className="block font-medium text-navy-900">
              Email me when new clips are added
            </span>
            <span className="block text-xs text-navy-900/55">
              {optIn
                ? "You're on the list. Change this any time in account settings."
                : "Only when there is something new. Unsubscribe in one click."}
            </span>
          </span>
        </label>
        {error && (
          <p className="mt-2 text-xs text-incorrect-ink" role="alert">
            {error}
          </p>
        )}

        <button
          type="button"
          onClick={close}
          disabled={saving}
          className={
            optIn
              ? "pebl-button-primary mt-4 inline-flex min-h-[44px] w-full items-center justify-center rounded-full px-6 py-3 text-sm font-semibold disabled:opacity-60"
              : "mt-3 min-h-[44px] w-full text-sm text-navy-900/60 underline underline-offset-2 hover:text-navy-900 disabled:opacity-60"
          }
        >
          {optIn ? "Keep spotting" : "Not now"}
        </button>
      </div>
    </div>
  );
}
