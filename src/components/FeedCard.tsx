"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import { siteLabel } from "@/lib/site-label";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { useCreatureQuiz } from "@/lib/useCreatureQuiz";
import type { BBoxFrame, FeedSnippet } from "./FeedPlayer";
import { MapModal } from "./MapModal";
import {
  isPictureAdjusted,
  PICTURE_MAX,
  PICTURE_MIN,
  setVideoSettings,
  stepSpeed,
  useVideoSettings,
  videoFilterFor,
  VIDEO_SPEEDS,
  type VideoSettings,
} from "@/lib/videoSettings";
import { SplitPanel } from "./idflow/SplitPanel";
import { DOCK_MEDIA_QUERY, useDocked, useSplitOpen } from "@/lib/split-screen";
import { useMediaQuery } from "@/lib/useMediaQuery";
import { resolveFarmByDeployment } from "@/lib/farms/catalogue";
import { SpeciesSuggestions } from "./idflow/SpeciesSuggestions";
import { SpeciesGallery } from "./SpeciesGallery";
import { AnnotatedSpeciesPhoto } from "./AnnotatedSpeciesPhoto";
import { ShapeGate } from "./ShapeGate";
import { SHAPE_CLASS_LABEL, SHAPE_CLASS_COMMIT_NOUN } from "@/lib/idguide/shape-class-labels";
import { FISH_ZONE_COARSE_NOUN, type FishZone } from "@/lib/idguide/traits";
import { BodyShapeGate } from "./idflow/BodyShapeGate";
import { CandidateGate } from "./idflow/CandidateGate";
import { CommentThread } from "./idflow/CommentThread";
import { RevealResult } from "./idflow/RevealResult";
import { bodyFormConfigFor } from "@/lib/idflow/body-forms";
import { flowReducer, initialFlowState } from "@/lib/idflow/flow";
import { emitTour, type TourSignal } from "@/lib/tour-bus";
import { DURATION, EASE, TRANSITION, spring } from "@/lib/motion";
import { manualTrackToBoxes } from "@/lib/manualTrack";
import { coverageAlpha, inCoverage, trackCoverage } from "@/lib/trackCoverage";
import { thumbnailSrc } from "@/lib/thumbnail-src";
import { chooseVideoSrc } from "@/lib/video-rendition-select";
import { belowNotices, NOTICE_RIGHT_VAR } from "@/lib/feed-notice-row";

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

const TRACE_POINT_LIMIT = 40;
// How far the clip can be magnified. Past ~4x a 1080p source is mush, and the
// point of this zoom is reading a diagnostic feature, not pixel-peeping.
const MAX_ZOOM = 4;
// One press of the +/- buttons. Multiplicative so each press feels the same
// size at any level, unlike a fixed +0.5 which crawls once you are zoomed in.
const ZOOM_BUTTON_STEP = 1.4;
// The ends of the shared playback-rate ladder, so the speed buttons can grey out
// at the limits rather than silently doing nothing.
const MIN_SPEED = VIDEO_SPEEDS[0];
const MAX_SPEED = VIDEO_SPEEDS[VIDEO_SPEEDS.length - 1];

/**
 * One capsule of the on-clip control stack. Each instrument (magnify, speed,
 * play) gets its own, so the stack reads as three tools rather than one long
 * strip of glyphs.
 */
function ClipControlGroup({ row, children }: { row?: boolean; children: React.ReactNode }) {
  return (
    <div
      className={`flex overflow-hidden rounded-full border border-white/15 bg-black/55 backdrop-blur-sm ${
        row ? "flex-row" : "flex-col"
      }`}
    >
      {children}
    </div>
  );
}

/**
 * One button inside a capsule. Extracted so the buttons cannot drift apart
 * visually, and so the 44px touch target is stated once. `divided` draws the
 * hairline that separates it from whatever sits above it in the same capsule;
 * `active` marks the one picture tool whose stepper is currently open.
 */
function ClipControlButton({
  onClick,
  disabled,
  label,
  title,
  divided,
  row,
  active,
  expanded,
  children,
}: {
  onClick: () => void;
  disabled?: boolean;
  label: string;
  title?: string;
  divided?: boolean;
  row?: boolean;
  active?: boolean;
  expanded?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      aria-expanded={expanded}
      title={title ?? label}
      className={`inline-flex h-11 w-11 flex-col items-center justify-center gap-px hover:bg-white/15 hover:text-white disabled:opacity-35 disabled:hover:bg-transparent ${
        active ? "bg-teal-500/25 text-teal-200" : "text-white/85"
      }${divided ? (row ? " border-l border-white/15" : " border-t border-white/15") : ""}`}
    >
      {children}
    </button>
  );
}

// One row of a capsule, i.e. ClipControlButton's h-11. Stated because the
// picture stepper is positioned against it, and a button that grew without this
// following would leave the stepper pointing at the wrong tool.
const CONTROL_ROW_PX = 44;

type ClipToolId = "zoom" | "speed" | "brightness" | "contrast";

/**
 * The clip's control tools: magnify, speed, brightness, contrast.
 *
 * Each is ONE button carrying its glyph and its live value, which opens a -/+
 * stepper beside it. That is the whole point of the shape: eight anonymous
 * arrows stacked down the side of a clip say nothing about what they do, while
 * a sun reading "+2" says both what it is and where it currently sits, and only
 * grows a stepper when you actually want to move it.
 *
 * The steppers are deliberately uniform (- then +) even though speed once had
 * its own double-triangles: the named button beside them supplies the meaning,
 * so one shape for "less" and one for "more" is less to learn.
 *
 * A tool bound to the current frame's state, which is what the stack renders.
 * Zoom is component state and the other three are persisted video settings, so
 * they can only meet at this shape: a value to show and a step to take.
 */
interface BoundClipTool {
  id: ClipToolId;
  /** Reads mid-sentence in the aria labels ("Increase brightness"), so lower case. */
  name: string;
  icon: React.ReactNode;
  /** The live value, shown under the glyph so a collapsed tool is never blind. */
  value: string;
  step: (direction: 1 | -1) => void;
  /** True when a press that way would do nothing, so the button greys out instead. */
  atLimit: (direction: 1 | -1) => boolean;
}

/** The three tools backed by the shared, persisted video settings. */
interface PictureTool {
  id: Exclude<ClipToolId, "zoom">;
  name: string;
  icon: React.ReactNode;
  read: (s: VideoSettings) => string;
  step: (s: VideoSettings, direction: 1 | -1) => Partial<VideoSettings>;
  atLimit: (s: VideoSettings, direction: 1 | -1) => boolean;
}

const signed = (v: number) => (v > 0 ? `+${v}` : `${v}`);

// Zoom lands on awkward numbers because each press multiplies (1.96x, 2.744x).
// One decimal is all the readout can usefully say, and all a reader wants.
const readZoom = (z: number) => `${Math.round(z * 10) / 10}×`;

const MAGNIFY_ICON = (
  <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <circle cx="6.9" cy="6.9" r="4.4" stroke="currentColor" strokeWidth="1.5" />
    <path d="M10.2 10.2 14 14" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
  </svg>
);

const PICTURE_TOOLS: readonly PictureTool[] = [
  {
    id: "speed",
    name: "playback speed",
    icon: (
      <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
        <path d="M2 3.6 7.2 8 2 12.4Z" />
        <path d="M8.8 3.6 14 8l-5.2 4.4Z" />
      </svg>
    ),
    read: (s) => `${s.speed}×`,
    step: (s, direction) => ({ speed: stepSpeed(s.speed, direction) }),
    atLimit: (s, direction) =>
      direction === 1 ? s.speed >= MAX_SPEED : s.speed <= MIN_SPEED,
  },
  {
    id: "brightness",
    name: "brightness",
    icon: (
      <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <circle cx="8" cy="8" r="2.9" stroke="currentColor" strokeWidth="1.4" />
        <path
          d="M8 1.2v1.6M8 13.2v1.6M1.2 8h1.6M13.2 8h1.6M3.2 3.2l1.1 1.1M11.7 11.7l1.1 1.1M12.8 3.2l-1.1 1.1M4.3 11.7l-1.1 1.1"
          stroke="currentColor"
          strokeWidth="1.4"
          strokeLinecap="round"
        />
      </svg>
    ),
    read: (s) => signed(s.brightness),
    step: (s, direction) => ({ brightness: s.brightness + direction }),
    atLimit: (s, direction) =>
      direction === 1 ? s.brightness >= PICTURE_MAX : s.brightness <= PICTURE_MIN,
  },
  {
    id: "contrast",
    name: "contrast",
    icon: (
      <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
        <circle cx="8" cy="8" r="5.8" fill="none" stroke="currentColor" strokeWidth="1.4" />
        <path d="M8 2.2a5.8 5.8 0 0 1 0 11.6Z" fill="currentColor" />
      </svg>
    ),
    read: (s) => signed(s.contrast),
    step: (s, direction) => ({ contrast: s.contrast + direction }),
    atLimit: (s, direction) =>
      direction === 1 ? s.contrast >= PICTURE_MAX : s.contrast <= PICTURE_MIN,
  },
];

/**
 * The zoom transform for a frame: where it is anchored, and how far the picture
 * is shifted to bring that anchor to the middle.
 *
 * Zooming about the animal alone would magnify it in place, leaving it stuck in
 * whichever corner it happened to occupy. So the picture is also translated to
 * carry the anchor toward the centre of the frame, clamped so the video edge is
 * never pulled inside the frame (which would show a black wedge). At zoom 1 the
 * translation is zero, so the natural fit is untouched.
 *
 * The video's CSS transform and the trail/ring projection are both derived from
 * this one result, which is what keeps the trace welded to the fish at any zoom.
 * It is the same invariant that already binds fitGeometry to the trail: if these
 * two ever disagree, the trace slides off the animal.
 */
function zoomTransform(
  fit: { renderedWidth: number; renderedHeight: number; offsetX: number; offsetY: number },
  center: { x: number; y: number } | null,
  frameWidth: number,
  frameHeight: number,
  zoom: number,
): { anchorX: number; anchorY: number; tx: number; ty: number } {
  const anchorX = center ? fit.offsetX + center.x * fit.renderedWidth : frameWidth / 2;
  const anchorY = center ? fit.offsetY + center.y * fit.renderedHeight : frameHeight / 2;
  if (zoom <= 1) return { anchorX, anchorY, tx: 0, ty: 0 };

  // Where the element's edges land after scaling about the anchor, and hence how
  // far it may be shifted before an edge crosses into the frame.
  const clampAxis = (anchor: number, extent: number, wanted: number) => {
    const min = extent - (anchor + (extent - anchor) * zoom); // right/bottom edge
    const max = -(anchor + (0 - anchor) * zoom); // left/top edge
    if (min > max) return 0; // scaled smaller than the frame: nothing to give
    return Math.min(max, Math.max(min, wanted));
  };

  return {
    anchorX,
    anchorY,
    tx: clampAxis(anchorX, frameWidth, frameWidth / 2 - anchorX),
    ty: clampAxis(anchorY, frameHeight, frameHeight / 2 - anchorY),
  };
}

/** Map a frame-pixel point through the same transform the video is given. */
function applyZoomToPoint(
  x: number,
  y: number,
  t: { anchorX: number; anchorY: number; tx: number; ty: number },
  zoom: number,
): { x: number; y: number } {
  return {
    x: t.anchorX + t.tx + (x - t.anchorX) * zoom,
    y: t.anchorY + t.ty + (y - t.anchorY) * zoom,
  };
}

// Bbox smoothing, lower = smoother trail, slightly more lag.
const BBOX_SMOOTH_ALPHA = 0.15;
// Min pixel delta before pushing a new point into the trail buffer.
const TRAIL_MIN_STEP_PX = 3;
// Reset-fade duration when the video loops, in ms.
const LOOP_FADE_MS = 180;
// Ping highlight durations. A moving track gets a brief ~1.5s ring that FOLLOWS
// the fish; a single-point mark (no path to follow) gets one really short pulse.
// Keep HIGHLIGHT_FOLLOW_MS in sync with the `fs-fish-fade` CSS duration so the
// ring unmounts exactly as its fade-out finishes (no abrupt cut at full opacity).
const HIGHLIGHT_FOLLOW_MS = 1500;
const HIGHLIGHT_PULSE_MS = 900;

interface Point {
  x: number;
  y: number;
}

function hasUsableBox(box: BBoxFrame) {
  return [box.x_norm, box.y_norm, box.w_norm, box.h_norm].every(Number.isFinite);
}

function mix(a: number, b: number, amount: number) {
  return a + (b - a) * amount;
}

function interpolateBox(a: BBoxFrame, b: BBoxFrame, amount: number): BBoxFrame {
  return {
    frame_clip: mix(a.frame_clip, b.frame_clip, amount),
    x_norm: mix(a.x_norm, b.x_norm, amount),
    y_norm: mix(a.y_norm, b.y_norm, amount),
    w_norm: mix(a.w_norm, b.w_norm, amount),
    h_norm: mix(a.h_norm, b.h_norm, amount),
  };
}

/**
 * How a clip should fit its frame. A clip WIDER than the frame (a landscape clip
 * on a portrait phone) is shown object-cover so it FILLS the whole view and uses
 * the FULL HEIGHT of the source (the video's height is scaled up to the frame
 * height; the overflowing left/right is cropped, centred on the species so the
 * creature is never lost). A clip not wider than the frame keeps object-contain
 * (the whole frame, centred). No re-encode or canvas copy, so no quality is lost
 * beyond the native scaling the browser already does.
 *
 * Returns the same projection geometry the bbox trail + "locate" ping use, so the
 * overlay stays pinned to the real pixels under either fit.
 */
function fitGeometry(
  cw: number,
  ch: number,
  vw: number,
  vh: number,
  center: { x: number; y: number } | null,
) {
  const cover = vw / vh > cw / ch;
  const scale = cover ? Math.max(cw / vw, ch / vh) : Math.min(cw / vw, ch / vh);
  const renderedWidth = vw * scale;
  const renderedHeight = vh * scale;
  // object-position fractions (0..1). Contain stays centred (0.5). Cover centres
  // the cropped axis on the species; the non-cropped axis has no slack, so 0.5.
  let posX = 0.5;
  let posY = 0.5;
  if (cover && center) {
    if (renderedWidth - cw > 0.5)
      posX = clamp01((cw / 2 - center.x * renderedWidth) / (cw - renderedWidth));
    if (renderedHeight - ch > 0.5)
      posY = clamp01((ch / 2 - center.y * renderedHeight) / (ch - renderedHeight));
  }
  return {
    cover,
    renderedWidth,
    renderedHeight,
    posX,
    posY,
    offsetX: (cw - renderedWidth) * posX,
    offsetY: (ch - renderedHeight) * posY,
  };
}

function getBoxAtProgress(bboxes: BBoxFrame[], progress: number) {
  if (bboxes.length === 0) return null;
  if (bboxes.length === 1) return bboxes[0];

  // Absolute path: the track carries its real position in the clip, so honour
  // it instead of stretching. Outside the tracked window the nearest end is
  // held (the caller fades the trail out there, so the held value is never
  // drawn at full strength as if it were a measurement).
  const coverage = trackCoverage(bboxes);
  if (coverage) {
    const p = clamp01(progress);
    if (p <= coverage.start) return bboxes[0];
    if (p >= coverage.end) return bboxes[bboxes.length - 1];
    const upper = bboxes.findIndex((box) => (box.t_norm ?? 0) >= p);
    if (upper <= 0) return bboxes[0];
    const lo = bboxes[upper - 1];
    const hi = bboxes[upper];
    const span = (hi.t_norm ?? 0) - (lo.t_norm ?? 0);
    return interpolateBox(lo, hi, span > 0 ? (p - (lo.t_norm ?? 0)) / span : 0);
  }

  const firstFrame = bboxes[0].frame_clip;
  const lastFrame = bboxes[bboxes.length - 1].frame_clip;

  if (lastFrame <= firstFrame) {
    const scaledIndex = clamp01(progress) * (bboxes.length - 1);
    const lowerIndex = Math.floor(scaledIndex);
    const upperIndex = Math.min(bboxes.length - 1, lowerIndex + 1);
    return interpolateBox(bboxes[lowerIndex], bboxes[upperIndex], scaledIndex - lowerIndex);
  }

  const targetFrame = firstFrame + clamp01(progress) * (lastFrame - firstFrame);
  const upperIndex = bboxes.findIndex((box) => box.frame_clip >= targetFrame);
  if (upperIndex === -1) return bboxes[bboxes.length - 1];
  if (upperIndex === 0) return bboxes[0];

  const lower = bboxes[upperIndex - 1];
  const upper = bboxes[upperIndex];
  const span = upper.frame_clip - lower.frame_clip;
  const amount = span > 0 ? (targetFrame - lower.frame_clip) / span : 0;
  return interpolateBox(lower, upper, amount);
}

// Catmull-Rom spline → cubic bezier SVG path for smooth curves through all stored points.
function buildSmoothPath(pts: Point[]): string {
  if (pts.length < 2) return "";
  if (pts.length === 2) {
    return `M${pts[0].x.toFixed(1)},${pts[0].y.toFixed(1)}L${pts[1].x.toFixed(1)},${pts[1].y.toFixed(1)}`;
  }
  const parts: string[] = [`M${pts[0].x.toFixed(1)},${pts[0].y.toFixed(1)}`];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(i - 1, 0)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(i + 2, pts.length - 1)];
    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;
    parts.push(
      `C${cp1x.toFixed(1)},${cp1y.toFixed(1)} ${cp2x.toFixed(1)},${cp2y.toFixed(1)} ${p2.x.toFixed(1)},${p2.y.toFixed(1)}`
    );
  }
  return parts.join("");
}

interface FeedCardProps {
  snippet: FeedSnippet;
  isActive: boolean;
  /** Attach the VIDEO (tens of MB per clip), so it stays a tight ±1 window. */
  preload: boolean;
  /** Attach the still imagery (poster, blurred backdrop, sharp still).
   *
   *  Deliberately a WIDER window than `preload`: a thumbnail is ~274 KB against
   *  a clip's ~30 MB, so buying a card or two of scroll headroom is cheap here
   *  and ruinous there. Without the headroom a fast scroll can outrun the
   *  poster download and show a black card, which is the one way this whole
   *  optimisation could read as a regression to a spotter. */
  showStill: boolean;
  hasNext: boolean;
  onAdvance: () => void;
  /** Q3A-T7: fired after a successful submit so the parent feed can
   *  optimistically move this card to the back of the queue. */
  onAnswered?: () => void;
  /** Server-side device guess for the video-rendition choice; see
   *  FeedPlayerProps and src/lib/device-guess.ts. */
  initialIsDesktopGuess?: boolean;
}

export function FeedCard({
  snippet,
  isActive,
  preload,
  showStill,
  hasNext,
  onAdvance,
  onAnswered,
  initialIsDesktopGuess = false,
}: FeedCardProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const overlayRef = useRef<SVGSVGElement>(null);
  const trailPathRef = useRef<SVGPathElement>(null);
  const trailGlowPathRef = useRef<SVGPathElement>(null);
  const gradRef = useRef<SVGLinearGradientElement>(null);
  const glowGradRef = useRef<SVGLinearGradientElement>(null);
  const progressRef = useRef<HTMLDivElement>(null);
  const settings = useVideoSettings();
  const [mapOpen, setMapOpen] = useState(false);
  // Provenance popover (depth · site · date) behind the bottom-right info
  // button. Tapping the site name inside it opens the MapModal.
  const [metaOpen, setMetaOpen] = useState(false);
  // Starts COLLAPSED, and that is the watch-first gate itself rather than a
  // cosmetic default. Initialised to `false` this rendered the expanded panel
  // on the server and on the first client paint, and a mount effect then
  // collapsed it unconditionally, so every visit to /feed opened on a
  // half-height empty sheet (the guess UI is client-only, so the panel had no
  // content to show yet) with the clip letterboxed into the half above it,
  // before snapping to the full-bleed clip. Nothing ever wanted the panel open
  // at first paint: `myAnswer` is fetched client-side, so it is null then, and
  // the gate below can only be satisfied by watching or by an explicit tap.
  const [panelCollapsed, setPanelCollapsed] = useState(true);
  // UX-0: the "Spot It" rung flow, shape gate (Rung 1) → body-shape gate
  // (Rung 2) → candidate gate (Rung 3), with the MCQ tile grid as the
  // "skip to guess" fast path. Transitions live in the tested pure reducer
  // (src/lib/idflow/flow.ts); the booleans are destructured back out so every
  // JSX guard + gate prop below is unchanged. selectedShape null = the user
  // chose "Not sure" (Rung 3 narrows the whole catalogue), so it never dead-ends.
  const [flow, dispatch] = useReducer(flowReducer, initialFlowState);
  const {
    shapeGateOpen,
    bodyGateOpen,
    spotItActive,
    guessMode,
    selectedShape,
    formSeed,
    ruledOut,
  } = flow;
  // (3 Jun) Breadcrumb labels + whether Rung 2 applies, for the gates' Back /
  // breadcrumb nav. Cheap to derive; memoised so playback re-renders don't churn it.
  const rungNav = useMemo(() => {
    const rung2Applies = selectedShape ? !!bodyFormConfigFor(selectedShape) : false;
    const shapeLabel = selectedShape ? SHAPE_CLASS_LABEL[selectedShape] : "Any shape";
    const formLabel =
      formSeed?.value && selectedShape
        ? bodyFormConfigFor(selectedShape)?.options.find((o) => o.value === formSeed.value)?.label ?? null
        : null;
    return { rung2Applies, shapeLabel, formLabel };
  }, [selectedShape, formSeed]);
  // Jump back to a given rung, resetting downstream picks so they're re-made.
  const goToRung1 = useCallback(() => dispatch({ type: "goToRung1" }), []);
  const goToRung2 = useCallback(() => dispatch({ type: "goToRung2" }), []);
  // Soft "here's the fish" highlight: a gentle concentric ring that FOLLOWS the
  // creature along its bbox track (synced to playback) for ~1.5s. It is shown
  // ONLY when the user taps the radar "locate the fish" ping (handlePing), it
  // never auto-appears. During the first loop the centre-track trace already
  // shows where the fish is, so an automatic ring on top would double up.
  // `key` restarts the CSS fade/pulse; the per-frame position is driven
  // imperatively on ringRef.
  const [highlight, setHighlight] = useState<{ key: number; short: boolean } | null>(null);
  const highlightTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ringRef = useRef<HTMLDivElement>(null);
  // S2-T11: watch-first. The panel starts collapsed (see panelCollapsed above)
  // and opens only on an explicit tap, so this flag no longer gates the panel;
  // it marks the end of the first loop, which retires the centre-track trace
  // and softens the pill's hint text.
  const [hasCompletedFirstLoop, setHasCompletedFirstLoop] = useState(false);
  // Trace active on first play only; hides once the video loops.
  const showTracking = !hasCompletedFirstLoop;
  const [hasIdentifiedOnce, setHasIdentifiedOnce] = useState(true); // optimistic; corrected on mount
  const [showInputHint, setShowInputHint] = useState(false);
  const [submitPulse, setSubmitPulse] = useState<"none" | "correct">("none");
  // One-time discoverability nudge for "tap the clip to identify".
  const [showTapHint, setShowTapHint] = useState(false);
  // Latches true the first time the user taps to identify on this card. Before
  // that the idle clip just shows the "Tap to name species" prompt; after it,
  // the depth/location/date HUD appears bottom-left (and the prompt retires).
  const [hasTappedIdentify, setHasTappedIdentify] = useState(false);
  const [keyboardOffset, setKeyboardOffset] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const articleRef = useRef<HTMLElement>(null);
  // Wide viewport: the working half docks beside the clip instead of sliding up
  // under it. Same 768px cut as the split itself (`useDocked`), and the same
  // shared MediaQueryList: this card used to construct its own list and change
  // listener, times every card in the feed. A `matchMedia` lazy initialiser is
  // still off the table (it returned true on a wide client but false on the
  // server, desynced hydration and crashed the feed's Suspense boundary); the
  // store behind `useDocked` hydrates as false and reads the real value only
  // once hydration is done, or straight away for anything mounted after it.
  const isDesktop = useDocked();
  // The 720p rendition errored (missing object, a row backfilled mid-failure):
  // fall back to the always-present 1080p master rather than ever showing a
  // broken player over a rendition problem. Resets to false on every fresh
  // mount, which windowing already gives this component (see RENDER_WINDOW in
  // FeedPlayer): a card scrolled back into range starts this over rather than
  // carrying a stale failure from a different visit.
  const [sdFailed, setSdFailed] = useState(false);
  // The 1080p master on desktop (docked-panel room, comfortable zoom, more
  // likely careful identification work); the 720p rendition on a phone,
  // whose screen has no more pixels to show either way, once one exists (see
  // src/lib/video-rendition-select.ts for the full reasoning).
  //
  // A SEPARATE query from `isDesktop` above, deliberately: `isDesktop`
  // exists for LAYOUT (the split screen), where defaulting false on the
  // server and correcting after hydration is free, CSS has no cost to being
  // briefly wrong. This chooses a FETCHED FILE, where the server's default is
  // what the browser acts on the instant the HTML is parsed, before React
  // ever runs. Seeding it from the server's own User-Agent guess
  // (`initialIsDesktopGuess`, see FeedPlayerProps) means a real desktop
  // visitor's SSR HTML already asks for the master, instead of fetching the
  // SD rendition first and the master second once hydration corrects it,
  // which is what sharing `isDesktop` here did in practice (caught on a
  // benchmark run 7 Sep 2026: the active card downloaded both files).
  const isDesktopForRendition = useMediaQuery(DOCK_MEDIA_QUERY, initialIsDesktopGuess);
  const { src: chosenVideoSrc, isSd: usingSdSource } = chooseVideoSrc(snippet, {
    isDesktop: isDesktopForRendition,
    sdFailed,
  });

  // One-time "tap the clip to identify" nudge: shown the first time an active
  // card idles, auto-dismissed after 5s, and never shown again once seen or once
  // the user has identified anything.
  useEffect(() => {
    if (!isActive) return;
    try {
      if (localStorage.getItem("fishspotter:tapHintSeen") === "1") return;
      if (localStorage.getItem("fishspotter:hasIdentified") === "1") return;
    } catch {}
    setShowTapHint(true);
    const t = window.setTimeout(() => {
      setShowTapHint(false);
      try {
        localStorage.setItem("fishspotter:tapHintSeen", "1");
      } catch {}
    }, 5000);
    return () => window.clearTimeout(t);
  }, [isActive]);

  const hasLocation =
    typeof snippet.lat === "number" &&
    typeof snippet.lon === "number" &&
    Number.isFinite(snippet.lat) &&
    Number.isFinite(snippet.lon);

  // Persist panel-collapsed state across cards in the same session.
  useEffect(() => {
    try {
      if (localStorage.getItem("fishspotter:panelCollapsed") === "1") {
        setPanelCollapsed(true);
      }
      setHasIdentifiedOnce(localStorage.getItem("fishspotter:hasIdentified") === "1");
    } catch {}
  }, []);
  const togglePanel = useCallback((next: boolean) => {
    setPanelCollapsed(next);
    try {
      localStorage.setItem("fishspotter:panelCollapsed", next ? "1" : "0");
    } catch {}
  }, []);

  // Keyboard shortcut: press H while the active card is in view to
  // toggle the identification panel, gives users a fast way to flip
  // between looking at the video (for shape, markings, behaviour) and
  // the candidate picker without hunting for the minimize button.
  // Skip when focus is in a text input so typing "h" still works.
  useEffect(() => {
    if (!isActive) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "h" && e.key !== "H") return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) {
        return;
      }
      e.preventDefault();
      setPanelCollapsed((prev) => {
        const next = !prev;
        try {
          localStorage.setItem("fishspotter:panelCollapsed", next ? "1" : "0");
        } catch {}
        return next;
      });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isActive]);

  // S2-T11: watch the video for a single full loop and flip the gate.
  // Detect a loop by listening for `ended` (browser auto-loops with the
  // <video loop> attribute, but ended still fires on each cycle on
  // some browsers; we additionally watch for currentTime jumping
  // backwards as a fallback). Once true, the gate stays true for
  // the lifetime of the card.
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    if (hasCompletedFirstLoop) return;
    let lastTime = 0;
    const onLoopMaybe = () => {
      setHasCompletedFirstLoop(true);
      v.removeEventListener("ended", onLoopMaybe);
      v.removeEventListener("timeupdate", onTime);
    };
    const onTime = () => {
      // Time jumping backwards by >0.3s is a loop wrap.
      if (lastTime - v.currentTime > 0.3) {
        onLoopMaybe();
        return;
      }
      lastTime = v.currentTime;
    };
    v.addEventListener("ended", onLoopMaybe);
    v.addEventListener("timeupdate", onTime);
    return () => {
      v.removeEventListener("ended", onLoopMaybe);
      v.removeEventListener("timeupdate", onTime);
    };
  }, [hasCompletedFirstLoop]);

  // The expanded quiz panel renders only once the gate is satisfied (the clip
  // has looped) or the user has explicitly tapped the pill open. That used to
  // be a mount effect collapsing an initially-open panel; it is now the
  // `panelCollapsed` initial state above, because collapsing after the first
  // paint IS the flash. The collapse is deliberately never persisted to
  // localStorage: it is the watch-first gate, not a user preference.

  // (3 Jun fix) The identify panel no longer auto-expands after the first
  // video loop. The clip loops indefinitely and the panel opens ONLY on an
  // explicit user action, tapping the collapsed "tap to identify" pill or
  // the H shortcut, so watching is never interrupted by a popup. The
  // first-loop signal is still tracked (it softens the pill hint text), it
  // just no longer forces the panel open.

  // Apply playback speed when it changes.
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    v.playbackRate = settings.speed;
  }, [settings.speed, isActive]);

  // Clips are always silent (the "Video sound" toggle was removed on 30 Aug
  // 2026). The <video> already carries the `muted` attribute; this pins the DOM
  // property too, because autoplay is conditional on it and React does not
  // reliably reflect `muted` onto the element on the initial render. A card that
  // came back unmuted would simply refuse to play.
  useEffect(() => {
    const v = videoRef.current;
    if (v) v.muted = true;
  }, [isActive]);

  // Track mobile virtual keyboard so the panel rises above it.
  useEffect(() => {
    if (typeof window === "undefined" || !window.visualViewport) return;
    const vv = window.visualViewport;
    const onResize = () => {
      const offset = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
      setKeyboardOffset(offset);
    };
    vv.addEventListener("resize", onResize);
    vv.addEventListener("scroll", onResize);
    return () => {
      vv.removeEventListener("resize", onResize);
      vv.removeEventListener("scroll", onResize);
    };
  }, []);
  const reduceMotion = useReducedMotion();
  const {
    session,
    status,
    myAnswer,
    stats,
    submitting,
    answerText,
    setAnswerText,
    submitError,
    handleSubmit,
    editAnswer,
    setEditFocusCallback,
    guestAnswerCount,
    signUpHref,
    rewardProgress,
  } = useCreatureQuiz(snippet, "/feed");

  // S2-T09: tell the hook how to refocus the input on edit. Only used
  // when the DEGENERATE fallback renders the legacy input, otherwise
  // the inputRef is null and the callback is a harmless no-op.
  useEffect(() => {
    setEditFocusCallback(() => {
      inputRef.current?.focus();
    });
    return () => setEditFocusCallback(null);
  }, [setEditFocusCallback]);

  // First-run tour signals. The tour is a spotlight over the LIVE app (see
  // src/components/onboarding/OnboardingTour.tsx) mounted as a sibling of the
  // feed, so it cannot read this reducer directly. Each rung transition is
  // announced on the tour bus and the tour jumps to the step that signal
  // belongs to.
  //
  // These are statements of fact ("the candidate gate is now open"), not
  // instructions. Nothing here knows or cares whether a tour is running, and
  // emitting into an empty room costs one CustomEvent, so there is no coupling
  // back from the app to the tour. Only the ACTIVE card speaks, or the
  // neighbours the feed keeps mounted would narrate over it.
  const lastSignalRef = useRef<TourSignal | null>(null);
  useEffect(() => {
    if (!isActive) return;
    const signal: TourSignal | null = myAnswer
      ? "committed"
      : spotItActive
        ? "candidates-open"
        : bodyGateOpen
          ? "form-gate-open"
          : shapeGateOpen
            ? "identify-opened"
            : null;
    if (!signal || signal === lastSignalRef.current) return;
    lastSignalRef.current = signal;
    emitTour(signal);
  }, [isActive, shapeGateOpen, bodyGateOpen, spotItActive, myAnswer]);

  const bboxes = useMemo(() => {
    // Prefer the hand-marked manual track when present, a far cleaner signal
    // than the auto RT-DETR/motion boxes. Centre points map to zero-size boxes
    // so the trail renderer below treats (x_norm, y_norm) as the fish centre
    // with no other change (centre = x_norm + w_norm/2 = x_norm when w_norm=0).
    const manual = snippet.manualTrack;
    const source: BBoxFrame[] =
      manual && manual.length > 0 ? manualTrackToBoxes(manual) : snippet.bboxes ?? [];
    return source
      .filter(hasUsableBox)
      .map((box, index) => ({
        ...box,
        frame_clip: Number.isFinite(box.frame_clip) ? box.frame_clip : index,
      }))
      .sort((a, b) => a.frame_clip - b.frame_clip);
  }, [snippet.bboxes, snippet.manualTrack]);

  // Median species centre (normalized) across the track: the target the cover
  // crop pans to so a landscape clip fills the screen ON the creature, not on
  // whatever happens to sit in the middle of the wide frame.
  const speciesCenter = useMemo(() => {
    if (bboxes.length === 0) return null;
    const med = (vals: number[]) => {
      const s = [...vals].sort((a, b) => a - b);
      return s[Math.floor(s.length / 2)];
    };
    return {
      x: med(bboxes.map((b) => b.x_norm + b.w_norm / 2)),
      y: med(bboxes.map((b) => b.y_norm + b.h_norm / 2)),
    };
  }, [bboxes]);
  // Mirror into a ref so the per-frame trail loop reads the latest without
  // re-subscribing its effect.
  const speciesCenterRef = useRef(speciesCenter);
  speciesCenterRef.current = speciesCenter;

  // True when the clip is wider than the frame and fills it (object-cover): the
  // ambient blur fill is then fully occluded, so we skip rendering it.
  const [videoCovers, setVideoCovers] = useState(false);

  // Zoom into the clip, always ANCHORED ON THE ANIMAL. 1 = the natural fit.
  // Driven by the wheel, a two-finger pinch, or the +/- buttons; every route
  // ends up here. The ref mirrors it for the per-frame trail/ring loops, which
  // must not re-subscribe on each zoom step.
  const [zoom, setZoom] = useState(1);
  const zoomRef = useRef(1);
  zoomRef.current = zoom;

  // Which tool has its stepper open, at most one at a time so the control stack
  // cannot grow taller than the clip it sits on.
  const [openTool, setOpenTool] = useState<ClipToolId | null>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  // A Spot It gate is open, so the clip is sharing the frame with the panel.
  // Only tracks open/closed (not the live drag size, which goes straight to CSS
  // custom properties on the document element, see split-screen.ts) so this
  // stays a rare re-render: the selector re-renders the card when the answer
  // changes, never per frame of a resize drag.
  const splitMode = useSplitOpen();

  const applyZoom = useCallback((next: number) => {
    setZoom(Math.min(MAX_ZOOM, Math.max(1, next)));
  }, []);

  // Magnify sits in the same capsule as the picture settings, and answers the
  // same question ("how do I see this better?"), so it gets the same shape: one
  // named button that opens a stepper. It is bound here rather than declared at
  // module scope because zoom is this card's own state, not a stored setting.
  const clipTools = useMemo<BoundClipTool[]>(
    () => [
      {
        id: "zoom",
        name: "magnification",
        icon: MAGNIFY_ICON,
        value: readZoom(zoom),
        step: (direction) =>
          applyZoom(direction === 1 ? zoom * ZOOM_BUTTON_STEP : zoom / ZOOM_BUTTON_STEP),
        atLimit: (direction) => (direction === 1 ? zoom >= MAX_ZOOM : zoom <= 1),
      },
      ...PICTURE_TOOLS.map((tool) => ({
        id: tool.id,
        name: tool.name,
        icon: tool.icon,
        value: tool.read(settings),
        step: (direction: 1 | -1) => setVideoSettings(tool.step(settings, direction)),
        atLimit: (direction: 1 | -1) => tool.atLimit(settings, direction),
      })),
    ],
    [zoom, applyZoom, settings],
  );

  // Apply the fit (object-fit + object-position) once the intrinsic size is known
  // and whenever the frame resizes or the phone rotates. Landscape clips fill the
  // portrait frame using the full source height, cropped horizontally to the
  // species; portrait clips stay contained. Set imperatively so it survives
  // re-renders without being in the React style prop (which only carries the
  // colour filter).
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const apply = () => {
      const cw = video.clientWidth;
      const ch = video.clientHeight;
      const vw = video.videoWidth;
      const vh = video.videoHeight;
      if (!cw || !ch || !vw || !vh) return;
      const fit = fitGeometry(cw, ch, vw, vh, speciesCenterRef.current);
      video.style.objectFit = fit.cover ? "cover" : "contain";
      video.style.objectPosition = `${(fit.posX * 100).toFixed(2)}% ${(fit.posY * 100).toFixed(2)}%`;
      // Magnify about the animal, carrying it toward the middle as it grows.
      // Same transform the trail projection uses, so the trace and the ping ring
      // stay welded to the fish at any zoom level.
      const z = zoomRef.current;
      const t = zoomTransform(fit, speciesCenterRef.current, cw, ch, z);
      video.style.transformOrigin = `${t.anchorX.toFixed(2)}px ${t.anchorY.toFixed(2)}px`;
      video.style.transform =
        z > 1 ? `translate(${t.tx.toFixed(2)}px, ${t.ty.toFixed(2)}px) scale(${z})` : "";
      setVideoCovers(fit.cover);
    };
    apply();
    video.addEventListener("loadedmetadata", apply);
    const ro = new ResizeObserver(apply);
    ro.observe(video);
    return () => {
      video.removeEventListener("loadedmetadata", apply);
      ro.disconnect();
    };
    // zoom re-runs apply() so the transform tracks it; zoomRef carries the value
    // so the per-frame loops below never re-subscribe.
  }, [speciesCenter, zoom]);

  // Zoom input, scoped to the CLIP AREA only (frameRef), so the rest of the
  // card behaves exactly as before.
  //
  // The wheel is deliberately gated on split mode (or an existing zoom): in the
  // normal full-bleed feed a wheel is how you go to the next clip, and stealing
  // that would break the core navigation. Once the panel is open you are
  // inspecting one animal, not browsing, so the wheel becomes a magnifier.
  // A two-finger pinch is unambiguous and always zooms; a ONE-finger drag is
  // never intercepted, so swipe-for-next keeps working.
  useEffect(() => {
    const frame = frameRef.current;
    if (!frame || !isActive) return;

    const onWheel = (e: WheelEvent) => {
      if (!splitMode && zoomRef.current <= 1) return;
      e.preventDefault();
      applyZoom(zoomRef.current * Math.exp(-e.deltaY * 0.0015));
    };

    let pinchStartDistance = 0;
    let pinchStartZoom = 1;
    const distance = (t: TouchList) =>
      Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 2) return;
      pinchStartDistance = distance(e.touches);
      pinchStartZoom = zoomRef.current;
    };
    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length !== 2 || pinchStartDistance <= 0) return;
      e.preventDefault();
      applyZoom((pinchStartZoom * distance(e.touches)) / pinchStartDistance);
    };
    const onTouchEnd = (e: TouchEvent) => {
      if (e.touches.length < 2) pinchStartDistance = 0;
    };

    frame.addEventListener("wheel", onWheel, { passive: false });
    frame.addEventListener("touchstart", onTouchStart, { passive: true });
    frame.addEventListener("touchmove", onTouchMove, { passive: false });
    frame.addEventListener("touchend", onTouchEnd, { passive: true });
    frame.addEventListener("touchcancel", onTouchEnd, { passive: true });
    return () => {
      frame.removeEventListener("wheel", onWheel);
      frame.removeEventListener("touchstart", onTouchStart);
      frame.removeEventListener("touchmove", onTouchMove);
      frame.removeEventListener("touchend", onTouchEnd);
      frame.removeEventListener("touchcancel", onTouchEnd);
    };
  }, [isActive, splitMode, applyZoom]);

  // A card scrolled out of view goes back to its natural fit, so returning to it
  // later never lands on someone else's zoom.
  useEffect(() => {
    if (!isActive) {
      setZoom(1);
      setOpenTool(null);
    }
  }, [isActive]);

  // ...and it hands the screen back. The identify panel and the rungs are
  // per-clip working state, but the split they hold is GLOBAL: `useSplitPanel`
  // publishes one frame for the whole app, so a panel left open on the card
  // behind keeps EVERY other card reserving space for it, and the next clip
  // renders against a black band instead of going full bleed. Every card in the
  // feed is mounted at once, so this is not hypothetical, it is the normal path
  // out of a guess.
  //
  // It is also the reset the flow needs: finish naming a species, move on, and
  // the next clip starts on the video, splitting only when the viewer asks it
  // to. `setPanelCollapsed` directly rather than `togglePanel`, because this is
  // the watch-first gate re-arming, not the viewer expressing a preference, so
  // it must not be written to localStorage.
  useEffect(() => {
    if (isActive) return;
    setPanelCollapsed(true);
    setHasTappedIdentify(false);
    dispatch({ type: "closeAll" });
  }, [isActive]);

  // A single-point mark (1 centre point) has no path to follow, so its ping is
  // one really short pulse rather than the ~3s ring that tracks a moving fish.
  const isSinglePointTrack = bboxes.length <= 1;

  // Trigger the highlight: mounts the ring/pulse (the loop below drives its
  // position) and auto-clears so it stays a brief indicator. Bumping `key`
  // restarts the CSS animation. Moving tracks get the follow-ring; single-point
  // marks get one short pulse.
  const triggerHighlight = useCallback(() => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || bboxes.length === 0) return false;
    if (highlightTimerRef.current) clearTimeout(highlightTimerRef.current);
    const short = bboxes.length <= 1;
    setHighlight({ key: Date.now(), short });
    highlightTimerRef.current = setTimeout(
      () => setHighlight(null),
      short ? HIGHLIGHT_PULSE_MS : HIGHLIGHT_FOLLOW_MS,
    );
    return true;
  }, [bboxes]);

  const [pingActive, setPingActive] = useState(false);
  const pingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const handlePing = useCallback(() => {
    if (!triggerHighlight()) return;
    if (pingTimerRef.current) clearTimeout(pingTimerRef.current);
    setPingActive(true);
    pingTimerRef.current = setTimeout(
      () => setPingActive(false),
      isSinglePointTrack ? HIGHLIGHT_PULSE_MS : HIGHLIGHT_FOLLOW_MS,
    );
  }, [triggerHighlight, isSinglePointTrack]);

  // Tear the follow-highlight ring (and its timers) down when the card scrolls
  // out of view. The ring is only ever raised by an explicit ping tap
  // (handlePing); it auto-clears after ~1.5s on its own, but a card going inactive
  // mid-pulse must drop it immediately so it never lingers on the wrong clip.
  useEffect(() => {
    if (isActive) return;
    if (highlightTimerRef.current) clearTimeout(highlightTimerRef.current);
    if (pingTimerRef.current) clearTimeout(pingTimerRef.current);
    setHighlight(null);
    setPingActive(false);
  }, [isActive]);

  // While the highlight is mounted, follow the creature along its bbox track in
  // sync with playback (same getBoxAtProgress + fitGeometry projection the clip
  // uses), so the ring sits on the fish and moves with it. A single-box track
  // resolves to a fixed point (one pulse in place); a multi-box track moves
  // along, showing the fish's direction.
  useEffect(() => {
    if (!highlight || !isActive || bboxes.length === 0) return;
    const video = videoRef.current;
    if (!video) return;
    let cancelled = false;
    let rafId = 0;
    let rvfcId = 0;
    const step = (mediaTime: number) => {
      const dur = video.duration;
      if (!Number.isFinite(dur) || dur <= 0) return;
      const t = Math.min(Math.max(mediaTime, 0), dur);
      const bbox = getBoxAtProgress(bboxes, t / dur);
      if (!bbox) return;
      const cw = video.clientWidth;
      const ch = video.clientHeight;
      const vw = video.videoWidth;
      const vh = video.videoHeight;
      if (!cw || !ch || !vw || !vh) return;
      const { renderedWidth, renderedHeight, offsetX, offsetY } = fitGeometry(
        cw,
        ch,
        vw,
        vh,
        speciesCenterRef.current,
      );
      const zt = zoomTransform(
        { renderedWidth, renderedHeight, offsetX, offsetY },
        speciesCenterRef.current,
        cw,
        ch,
        zoomRef.current,
      );
      const p = applyZoomToPoint(
        offsetX + (bbox.x_norm + bbox.w_norm / 2) * renderedWidth,
        offsetY + (bbox.y_norm + bbox.h_norm / 2) * renderedHeight,
        zt,
        zoomRef.current,
      );
      const el = ringRef.current;
      if (el) el.style.transform = `translate3d(${p.x}px, ${p.y}px, 0)`;
    };
    type RVFCMeta = { mediaTime: number };
    type RVFCCallback = (now: number, metadata: RVFCMeta) => void;
    type VideoWithRVFC = HTMLVideoElement & {
      requestVideoFrameCallback?: (cb: RVFCCallback) => number;
      cancelVideoFrameCallback?: (id: number) => void;
    };
    const v = video as VideoWithRVFC;
    step(video.currentTime); // place it before the first frame to avoid a flash
    if (typeof v.requestVideoFrameCallback === "function") {
      const onFrame: RVFCCallback = (_now, metadata) => {
        if (cancelled) return;
        step(metadata.mediaTime);
        rvfcId = v.requestVideoFrameCallback!(onFrame);
      };
      rvfcId = v.requestVideoFrameCallback(onFrame);
    } else {
      const onRaf = () => {
        if (cancelled) return;
        step(video.currentTime);
        rafId = requestAnimationFrame(onRaf);
      };
      rafId = requestAnimationFrame(onRaf);
    }
    return () => {
      cancelled = true;
      if (rafId) cancelAnimationFrame(rafId);
      if (rvfcId && typeof v.cancelVideoFrameCallback === "function") {
        v.cancelVideoFrameCallback(rvfcId);
      }
    };
  }, [highlight, isActive, bboxes]);

  // Two separate facts, deliberately not one flag. `videoPaused` is the honest
  // playback state, kept truthful by the <video>'s own play/pause events, and it
  // only drives the play/pause glyph in the control stack. `autoplayBlocked` is
  // the narrower case the browser refused to start the clip, which is the only
  // one that earns the big scrim-and-triangle overlay: throwing that over a
  // frame the user deliberately paused to study would hide the animal behind
  // the very control they just used.
  const [videoPaused, setVideoPaused] = useState(false);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  // Safety net: a clip that 404s or is the wrong codec must not leave a frozen,
  // unresponsive card on stage. onError flips this; the active card then shows a
  // clear "didn't load / Skip" affordance. The poster still backs the identify
  // flow, so it degrades to a still-frame ID rather than a dead card. Cleared on
  // any fresh load attempt (onLoadStart) and on a successful onCanPlay.
  const [videoErrored, setVideoErrored] = useState(false);

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;

    if (!isActive) {
      v.pause();
      setVideoPaused(false);
      setAutoplayBlocked(false);
      return;
    }

    let cancelled = false;
    let inFlight = false;
    const disarm = () => {
      v.removeEventListener("loadeddata", attempt);
      v.removeEventListener("canplay", attempt);
    };

    // One play() at a time, and never before the element has a frame. This used
    // to fire play() at once, again from a `canplay` listener and a third time
    // from the JSX onCanPlay, and overlapping requests on one element are what
    // makes a browser reject with AbortError.
    const attempt = () => {
      const el = videoRef.current;
      if (cancelled || !el || inFlight || !el.paused) return;
      // HAVE_CURRENT_DATA. Below it, play() races the load; an event retries.
      if (el.readyState < 2) return;
      inFlight = true;
      el.play()
        .then(() => {
          if (cancelled) return;
          setVideoPaused(false);
          setAutoplayBlocked(false);
          // Started: stop retrying, so a later `canplay` (after a seek, say)
          // never restarts a clip the spotter paused to study a frame.
          disarm();
        })
        .catch(() => {
          // ANY refusal gets the tap-to-play overlay, not only NotAllowedError.
          // A swallowed AbortError left the card frozen on its poster with no
          // control, recoverable only by scrolling away and back (reported on
          // Firefox, Vanadium and Edge, 11 Aug 2026; the fix sat on an unmerged
          // branch until 29 Sep 2026).
          if (!cancelled && videoRef.current?.paused) {
            setVideoPaused(true);
            setAutoplayBlocked(true);
          }
        })
        .finally(() => {
          inFlight = false;
        });
    };

    // Retry as the element becomes playable: a cold card reaches
    // HAVE_CURRENT_DATA on `loadeddata`, one restored from cache can go
    // straight to `canplay`. A refused attempt retries here too, and the
    // <video>'s onPlay clears the overlay once one succeeds.
    v.addEventListener("loadeddata", attempt);
    v.addEventListener("canplay", attempt);
    attempt();

    return () => {
      cancelled = true;
      disarm();
    };
    // `preload` and the source matter: a card far enough out of the window has
    // its src removed, and a failed 720p rendition swaps to the master, so both
    // need fresh listeners on a re-loading element.
  }, [isActive, preload, chosenVideoSrc]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const overlay = overlayRef.current;
    const trailPath = trailPathRef.current;
    const trailGlowPath = trailGlowPathRef.current;
    const grad = gradRef.current;
    const glowGrad = glowGradRef.current;
    const progress = progressRef.current;

    // NB: object-fit / object-position belong to the fit effect above, never
    // reset them here. Clearing objectPosition on teardown snapped a
    // cover-cropped clip off the species the moment the trail retired (first
    // loop) and left every rewatch mis-cropped, with the "locate" ping ring
    // projected against the crop the video no longer had.
    const hideAll = () => {
      if (overlay) overlay.style.opacity = "0";
      if (progress) progress.style.transform = "scaleX(0)";
    };

    if (!isActive || bboxes.length === 0) {
      hideAll();
      return;
    }

    // The trail is a first-watch-only overlay, but this frame loop also drives
    // the playback progress bar + its loop pulse, which must keep running for
    // the card's whole active life (they used to freeze at zero once the first
    // loop finished). Only the trail drawing is gated on showTracking.
    const drawTrail = showTracking && !!overlay && !!trailPath && !!trailGlowPath;
    if (!drawTrail && overlay) overlay.style.opacity = "0";

    let cancelled = false;
    // Trail stored in WORLD (normalized) space, re-projected each frame so it
    // follows the camera correctly during pans.
    let worldPoints: Point[] = [];
    let smoothedNorm: Point | null = null;
    // Where the track actually has data. Null on clips cut tight around the
    // animal (no padding), which keeps them on the original full-clip path.
    const coverage = trackCoverage(bboxes);
    let prevTime = 0;
    let resetUntil = 0;
    let lastViewW = 0;
    let lastViewH = 0;

    const step = (mediaTime: number) => {
      const dur = video.duration;
      if (!Number.isFinite(dur) || dur <= 0) return;
      const t = Math.min(Math.max(mediaTime, 0), dur);

      // --- Loop reset detection ---
      const looped =
        (prevTime > dur - 0.15 && t < 0.15) || t < prevTime - 0.5;
      if (looped) {
        worldPoints = [];
        smoothedNorm = null;
        resetUntil = performance.now() + LOOP_FADE_MS;
        if (progress) {
          progress.classList.remove("fs-loop-pulse");
          // force reflow so the animation restarts
          void progress.offsetWidth;
          progress.classList.add("fs-loop-pulse");
        }
      }
      prevTime = t;

      if (progress) {
        progress.style.transform = `scaleX(${(t / dur).toFixed(4)})`;
      }

      if (!drawTrail || !overlay || !trailPath || !trailGlowPath) return;

      const bbox = getBoxAtProgress(bboxes, t / dur);
      if (!bbox) return;

      const cw = video.clientWidth;
      const ch = video.clientHeight;
      const vw = video.videoWidth;
      const vh = video.videoHeight;
      if (!cw || !ch || !vw || !vh) return;

      // Project the trail onto the clip exactly as it is shown: fitGeometry gives
      // the same cover/contain crop + object-position the <video> uses (landscape
      // clips are cover-cropped to the species, portrait clips are contained), so
      // the trail + ping stay pinned to the real pixels under either fit.
      const { renderedWidth, renderedHeight, offsetX, offsetY } = fitGeometry(
        cw,
        ch,
        vw,
        vh,
        speciesCenterRef.current,
      );

      const cxNorm = bbox.x_norm + bbox.w_norm / 2;
      const cyNorm = bbox.y_norm + bbox.h_norm / 2;

      // --- ViewBox only when size changes ---
      if (cw !== lastViewW || ch !== lastViewH) {
        overlay.setAttribute("viewBox", `0 0 ${cw} ${ch}`);
        lastViewW = cw;
        lastViewH = ch;
      }

      // --- EMA in normalized space so the trail follows correct world position ---
      smoothedNorm = smoothedNorm
        ? {
            x: mix(smoothedNorm.x, cxNorm, BBOX_SMOOTH_ALPHA),
            y: mix(smoothedNorm.y, cyNorm, BBOX_SMOOTH_ALPHA),
          }
        : { x: cxNorm, y: cyNorm };

      // --- Add new normalized trail point (dedup in normalized distance) ---
      // Only while the clip is inside the tracked window. Outside it
      // getBoxAtProgress holds the nearest end, so accumulating here would
      // pile identical points onto the head of the trail during the lead-in
      // and lead-out padding of a re-cut clip.
      const normStep = TRAIL_MIN_STEP_PX / Math.max(renderedWidth, renderedHeight);
      const lastWp = worldPoints[worldPoints.length - 1];
      if (
        inCoverage(t / dur, coverage) &&
        (!lastWp ||
          Math.hypot(lastWp.x - smoothedNorm.x, lastWp.y - smoothedNorm.y) > normStep)
      ) {
        worldPoints = [
          ...worldPoints,
          { x: smoothedNorm.x, y: smoothedNorm.y },
        ].slice(-TRACE_POINT_LIMIT);
      }

      // --- Fade overlay during loop reset, and across the edges of the data ---
      const inReset = performance.now() < resetUntil;
      overlay.style.opacity = inReset
        ? "0"
        : coverageAlpha(t / dur, coverage).toFixed(3);
      if (inReset) return;

      // --- Project the normalized trail onto the letterboxed (contained) video ---
      // Zoom is a scale about the animal, applied here with the same transform
      // the video is given, so the trace magnifies with the picture instead of
      // sliding off it.
      const z = zoomRef.current;
      const zt = zoomTransform(
        { renderedWidth, renderedHeight, offsetX, offsetY },
        speciesCenterRef.current,
        cw,
        ch,
        z,
      );
      const screenPoints: Point[] = worldPoints.map((p) =>
        applyZoomToPoint(
          offsetX + p.x * renderedWidth,
          offsetY + p.y * renderedHeight,
          zt,
          z,
        ),
      );

      const pathD = buildSmoothPath(screenPoints);
      trailPath.setAttribute("d", pathD);
      trailGlowPath.setAttribute("d", pathD);

      if (screenPoints.length >= 2 && grad && glowGrad) {
        const tail = screenPoints[0];
        const head = screenPoints[screenPoints.length - 1];
        for (const g of [grad, glowGrad]) {
          g.setAttribute("x1", tail.x.toFixed(1));
          g.setAttribute("y1", tail.y.toFixed(1));
          g.setAttribute("x2", head.x.toFixed(1));
          g.setAttribute("y2", head.y.toFixed(1));
        }
      }

    };

    // --- Frame-accurate scheduling: prefer requestVideoFrameCallback ---
    type RVFCMeta = { mediaTime: number };
    type RVFCCallback = (now: number, metadata: RVFCMeta) => void;
    type VideoWithRVFC = HTMLVideoElement & {
      requestVideoFrameCallback?: (cb: RVFCCallback) => number;
      cancelVideoFrameCallback?: (id: number) => void;
    };
    const v = video as VideoWithRVFC;
    let rafId = 0;
    let rvfcId = 0;

    if (typeof v.requestVideoFrameCallback === "function") {
      const onFrame: RVFCCallback = (_now, metadata) => {
        if (cancelled) return;
        step(metadata.mediaTime);
        rvfcId = v.requestVideoFrameCallback!(onFrame);
      };
      rvfcId = v.requestVideoFrameCallback(onFrame);
    } else {
      const onRaf = () => {
        if (cancelled) return;
        step(video.currentTime);
        rafId = requestAnimationFrame(onRaf);
      };
      rafId = requestAnimationFrame(onRaf);
    }

    return () => {
      cancelled = true;
      if (rafId) cancelAnimationFrame(rafId);
      if (rvfcId && typeof v.cancelVideoFrameCallback === "function") {
        v.cancelVideoFrameCallback(rvfcId);
      }
    };
  }, [bboxes, isActive, showTracking]);

  // Q4-A-10: the design review's #1 finding (signup + daily-driver
  // journeys, +AI-smell auditor) was that the reveal panel, the best
  // teaching moment in the app, is invisible because we auto-advance
  // 450ms after submit. First-time users submit and never find their
  // result. Fix: do nothing on submit beyond rendering the reveal.
  // The user reads the reveal in-place, then explicitly taps Next
  // (which also moves the card to the back via onAnswered). This also
  // means a walking mobile user can't have the reveal yanked away
  // before they finish reading it.
  const submitAndAdvance = useCallback(
    async (submit: () => Promise<boolean>) => {
      if (submitting) return;
      await submit();
      // No setTimeout. No onAdvance. No onAnswered. The reveal panel
      // is the destination, not a step. handleAdvanceFromReveal below
      // owns the transition out.
    },
    [submitting]
  );

  // Leaving this clip: hand the screen back BEFORE the scroll starts.
  //
  // The split is global, so a panel still open here is a band the NEXT clip
  // reserves for it. Waiting for the deactivate effect below to notice means
  // waiting on the IntersectionObserver, which does not fire until the smooth
  // scroll has finished, so the new clip paints against a black half first.
  // That is the "answer a species, press Next, half the page is black" report.
  //
  // Closing on the tap makes Next mean full-screen video, every time, and the
  // next clip splits only when its viewer asks it to.
  const leaveClip = useCallback(() => {
    setPanelCollapsed(true);
    dispatch({ type: "closeAll" });
  }, []);

  // Wrap onAdvance so the explicit Next/Skip tap also notifies the
  // parent to move-to-back. Stable identity for inline onClick.
  const handleAdvanceFromReveal = useCallback(() => {
    leaveClip();
    onAnswered?.();
    onAdvance();
  }, [leaveClip, onAdvance, onAnswered]);

  // Skip: same handover, but no answer to report.
  const handleSkip = useCallback(() => {
    leaveClip();
    onAdvance();
  }, [leaveClip, onAdvance]);

  // Pulse the panel teal when the user submits a correct answer.
  useEffect(() => {
    if (myAnswer?.isCorrect) {
      setSubmitPulse("correct");
      const t = window.setTimeout(() => setSubmitPulse("none"), 600);
      return () => window.clearTimeout(t);
    }
  }, [myAnswer?.isCorrect]);

  const handleConfirmAndAdvance = useCallback(async () => {
    if (!answerText.trim()) return;
    await submitAndAdvance(() => handleSubmit());
  }, [answerText, handleSubmit, submitAndAdvance]);

  // UX-4 reveal verdict tiers (Workstream E scored-by-rung). A "partial" is the
  // right shape class but wrong species (points > 0, isCorrect false). Only a
  // true miss (0 points) gets the error shake; partial reads as encouraging.
  const revealPartial =
    !!myAnswer && myAnswer.isCorrect === false && myAnswer.points > 0;
  const revealWrong =
    !!myAnswer && myAnswer.isCorrect === false && myAnswer.points === 0;
  const hasBboxes = bboxes.length > 0;

  // Stable per-snippet IDs for SVG defs (multiple FeedCards live in the DOM simultaneously).
  const gradId = `trail-grad-${snippet.id}`;
  const glowGradId = `trail-glow-grad-${snippet.id}`;
  const filterId = `dot-glow-${snippet.id}`;

  return (
    <article ref={articleRef} className="relative h-full min-h-0 overflow-hidden bg-black text-white">
      {/* (3 Jun) Video sits ABOVE a thin 56px docked bar so the clip is never
          overlapped by the identify entry while watching. All video overlays
          (bbox trail, progress, paused, fade) live in this container, so they
          inset together and stay aligned. */}
      <div
        ref={frameRef}
        // First-run tour anchor. Only the ACTIVE card carries it: the feed keeps
        // neighbouring cards mounted, and the spotlight must light the clip the
        // user is actually looking at.
        {...(isActive ? { "data-tour": "clip" } : {})}
        className="absolute top-0 right-0 overflow-hidden bg-black"
        style={{
          // Split screen with an open working half (the rung tiles, the reveal,
          // a comparison). The split publishes the inset it needs as custom
          // properties on the DOCUMENT element (see split-screen.ts), and this
          // frame inherits them, so the clip is RESIZED into the space that is
          // left rather than sitting behind the panel with the animal hidden
          // under it. No listener and no React render in this card: a custom
          // property change is a style recalc, which the video's ResizeObserver
          // above picks up to recompute fitGeometry, so the trail stays aligned
          // through every frame of a resize drag.
          //
          // The fallbacks reproduce the previous `inset-x-0 bottom-14` exactly;
          // the properties exist only while a split is open.
          left: "var(--gate-left, 0px)",
          bottom: "var(--gate-bottom, 3.5rem)",
        }}
      >
        {/* Blurred poster fill behind a CONTAINED (letterboxed) clip: a portrait
            clip letterboxes in a taller viewport, so this turns the bars into an
            ambient extension of the scene instead of dead black. A landscape clip
            COVERS the frame and fully occludes this, so it is skipped then.
            Decorative, behind the video + overlays, pointer-events-none so it
            never intercepts the tap-to-identify catcher. Reuses the poster. */}
        {!videoCovers && showStill && (
          /* eslint-disable-next-line @next/next/no-img-element -- decorative scaled+blurred backdrop; next/image adds nothing here */
          <img
            src={thumbnailSrc(snippet.thumbnailUrl)}
            alt=""
            aria-hidden="true"
            loading={isActive ? "eager" : "lazy"}
            className="pointer-events-none absolute inset-0 h-full w-full scale-125 object-cover blur-2xl brightness-50"
          />
        )}
        {/* Sharp clip still, eagerly fetched on the active/adjacent cards so the
            first frame paints immediately on a cold load instead of the dark
            card flashing blank before the video is ready. Same object-contain
            box as the video, which sits on top and occludes this the moment it
            has frames. Same URL as the video poster, so it's a single fetch. */}
        {showStill && (
          /* eslint-disable-next-line @next/next/no-img-element -- instant poster still; next/image adds nothing for a same-origin thumbnail */
          <img
            src={thumbnailSrc(snippet.thumbnailUrl)}
            alt=""
            aria-hidden="true"
            loading={isActive ? "eager" : "lazy"}
            className="pointer-events-none absolute inset-0 h-full w-full object-contain"
          />
        )}
        {/* `poster` rides the SAME ±1 gate as `src`, and so does the blurred
            backdrop above. Both matter, and it is worth saying why, because
            measuring only one of them is misleading.

            The feed used to fetch one FULL-SIZE thumbnail per snippet on load:
            measured 29 Aug 2026 at 139 images / ~37 MB (avg 274 KB, worst 529
            KB, each a 1920x1080 JPEG painted into a phone-sized card). That was
            the single largest cost on the page, several times the whole JS
            bundle.

            The trap: `poster` and the backdrop <img> point at the SAME URL, so
            the browser collapses them into ONE request. Gating just the poster
            therefore changes the poster COUNT while leaving the REQUEST count
            at 139, and a naive count of <video poster> attributes reads like a
            fix that has not happened. `loading="lazy"` does not save the
            backdrop either: it was measured loading all 139 at page load once
            the page was genuinely rendering. Gate both, and verify by counting
            thumbnail REQUESTS, not attributes. */}
        <video
          ref={videoRef}
          {...(preload ? { src: chosenVideoSrc } : {})}
          {...(showStill ? { poster: thumbnailSrc(snippet.thumbnailUrl) } : {})}
          muted
          playsInline
          loop
          preload={isActive ? "auto" : preload ? "metadata" : "none"}
          tabIndex={isActive ? 0 : -1}
          aria-label={`Underwater clip from ${siteLabel(snippet.site)} ${snippet.deployment}. Press space to play or pause.`}
          onLoadStart={() => setVideoErrored(false)}
          onPlay={() => {
            setVideoPaused(false);
            setAutoplayBlocked(false);
          }}
          onPause={() => {
            // Skip the deactivation pause: a card scrolled off stage is stopped
            // by us, not paused by the user, and must not come back wearing a
            // play glyph.
            if (isActive) setVideoPaused(true);
          }}
          // No play() here: the playback effect owns starting the clip, one
          // attempt at a time (a second caller is what raced into AbortError).
          onCanPlay={() => setVideoErrored(false)}
          onError={(e) => {
            const v = e.currentTarget;
            // A broken 720p rendition retries with the always-present master
            // instead of ever surfacing "this clip didn't load" over a
            // rendition problem. Setting sdFailed changes chosenVideoSrc,
            // which changes the `src` prop above and reloads the element.
            if (usingSdSource) {
              console.warn(
                "[FeedCard] 720p rendition failed, falling back to the master",
                v.error?.code,
                v.error?.message,
                snippet.videoUrlSd?.slice(-60),
              );
              setSdFailed(true);
              return;
            }
            setVideoErrored(true);
            console.error("[FeedCard] video error", v.error?.code, v.error?.message, chosenVideoSrc.slice(-60));
          }}
          onKeyDown={(e) => {
            if (!isActive) return;
            if (e.key === " " || e.key === "k") {
              e.preventDefault();
              const v = videoRef.current;
              if (!v) return;
              if (v.paused) {
                v.play().then(() => setVideoPaused(false)).catch(() => {});
              } else {
                v.pause();
              }
            }
          }}
          className="absolute inset-0 w-full h-full object-contain focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#DEF2F1]"
          style={{ filter: videoFilterFor(settings) }}
        />
        {/* Depth + location + date HUD has moved out of the top-left to the
            bottom-left (below the progress bar), and only appears after the
            first identify tap, see the metadata block just below the video
            frame. Keeps the idle clip clean: just "Tap to name species". */}
        {/* Playback progress bar, pulses on loop so the reset moment is visible */}
        {hasBboxes && (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-[3px] bg-white/10">
            <div
              ref={progressRef}
              className="h-full origin-left bg-teal-500/85 shadow-glow"
              style={{ transform: "scaleX(0)", willChange: "transform" }}
            />
          </div>
        )}
        {isActive && autoplayBlocked && (
          <button
            type="button"
            aria-label="Tap to play"
            onClick={() => {
              videoRef.current?.play().then(() => setVideoPaused(false)).catch(() => {});
            }}
            className="absolute inset-0 flex items-center justify-center bg-black/30 z-10"
          >
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-white/20 backdrop-blur-sm">
              <svg width="28" height="28" viewBox="0 0 24 24" fill="white">
                <polygon points="5,3 19,12 5,21" />
              </svg>
            </div>
          </button>
        )}
        {/* "New since your last visit" marker (src/lib/new-clips.ts). Top left,
            under the header and under whichever notice holds the left of the
            row below it (the "N new clips" banner or the "2 of 5 spotted"
            chip, src/lib/feed-notice-row.ts); the bottom of the frame belongs
            to the "Swipe up" hint. Gone once the clip is answered. Not a
            control, so it takes no taps. */}
        {snippet.isNew && !myAnswer && (
          <div
            className="pointer-events-none absolute left-3 z-20"
            style={{ top: belowNotices("left") }}
          >
            <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-600 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-eyebrow text-white shadow-menu">
              <svg width="8" height="8" viewBox="0 0 8 8" aria-hidden="true">
                <circle cx="4" cy="4" r="3" fill="currentColor" />
              </svg>
              New since last visit
            </span>
          </div>
        )}

        {/* Safety net: a clip that fails to load (404 / bad codec) shows a clear
            badge + Skip instead of a silent frozen card. Non-blocking: the poster
            still backs the identify flow, so a still-frame ID is possible; Skip
            snaps to the next clip. */}
        {isActive && videoErrored && (
          <div className="pointer-events-none absolute inset-x-0 top-3 z-20 flex justify-center px-4">
            <div className="pointer-events-auto flex items-center gap-3 rounded-full bg-black/70 px-4 py-2 text-xs text-white backdrop-blur-sm">
              <span>This clip didn&apos;t load.</span>
              <button
                type="button"
                onClick={() => {
                  const next = articleRef.current?.nextElementSibling;
                  if (next instanceof HTMLElement)
                    next.scrollIntoView({ behavior: "smooth" });
                }}
                className="rounded-full bg-white/20 px-3 py-1 font-medium hover:bg-white/30"
              >
                Skip
              </button>
            </div>
          </div>
        )}

        {/* Tap the clip itself to start identifying. A transparent catcher over
            the playing video opens the Spot It flow, only in the idle "watching"
            state (autoplay not blocked, not answered, no gate/strip open), and
            at z-10 so the panel (z-20) and docked bar (z-30) still take their own
            taps. Mutually exclusive with the tap-to-play overlay above.
            In guess mode the catcher stays OFF while the input panel is visible
            (a stray tap must not yank the user out of typing) but comes BACK when
            the panel is hidden, otherwise guessMode + Hide left the card with no
            touch affordance to answer at all (the only toggle was the desktop-only
            H key). */}
        {isActive &&
          !autoplayBlocked &&
          !myAnswer &&
          !shapeGateOpen &&
          !bodyGateOpen &&
          !spotItActive &&
          (!guessMode || panelCollapsed) && (
            <button
              type="button"
              aria-label="Identify this species"
              onClick={() => {
                setShowTapHint(false);
                setHasTappedIdentify(true);
                togglePanel(false);
                // Mid-guess (type-a-name) the user's context is the input panel,
                // restore it rather than stacking the shape gate on top of it.
                if (!guessMode) dispatch({ type: "openShapeGate" });
                try {
                  localStorage.setItem("fishspotter:hasIdentified", "1");
                  localStorage.setItem("fishspotter:tapHintSeen", "1");
                } catch {}
              }}
              className="absolute inset-0 z-10 cursor-pointer"
            />
          )}

        {/* One-time discoverability nudge for the tap-to-identify catcher above.
            pointer-events-none so the tap still reaches the catcher. */}
        {showTapHint &&
          isActive &&
          !autoplayBlocked &&
          !myAnswer &&
          !shapeGateOpen &&
          !bodyGateOpen &&
          !spotItActive &&
          !guessMode && (
            <motion.div
              aria-hidden="true"
              initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={TRANSITION.standard}
              className="pointer-events-none absolute left-1/2 top-[34%] z-30 -translate-x-1/2"
            >
              <span className="inline-flex items-center gap-2 whitespace-nowrap rounded-full border border-white/15 bg-navy-900/85 px-3.5 py-2 text-[12px] font-semibold text-white shadow-menu backdrop-blur">
                <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true" className="text-teal-300">
                  <path d="M6 7V3.6a1.3 1.3 0 0 1 2.6 0V7.4l1.3-.3a1.3 1.3 0 0 1 1.6 1.4l-.3 2.5a2 2 0 0 1-2 1.7H7.6a2 2 0 0 1-1.8-1.1L4.3 8.8A1.2 1.2 0 0 1 6 7.2z" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
                </svg>
                Not sure? Just pick the closest
              </span>
            </motion.div>
          )}

        {hasBboxes && (
          <>
            <svg
              ref={overlayRef}
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 h-full w-full opacity-0 transition-opacity duration-200"
              preserveAspectRatio="none"
            >
              <defs>
                <linearGradient id={gradId} ref={gradRef} gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="white" stopOpacity="0" />
                  <stop offset="100%" stopColor="white" stopOpacity="0.45" />
                </linearGradient>
                <linearGradient id={glowGradId} ref={glowGradRef} gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="white" stopOpacity="0" />
                  <stop offset="100%" stopColor="white" stopOpacity="0.14" />
                </linearGradient>
                <filter id={filterId} x="-100%" y="-100%" width="300%" height="300%">
                  <feGaussianBlur stdDeviation="6" />
                </filter>
              </defs>

              {/* Soft glow behind the trace */}
              <path
                ref={trailGlowPathRef}
                fill="none"
                stroke={`url(#${glowGradId})`}
                strokeWidth="12"
                strokeLinecap="round"
                strokeLinejoin="round"
                filter={`url(#${filterId})`}
              />

              {/* Crisp main trace */}
              <path
                ref={trailPathRef}
                fill="none"
                stroke={`url(#${gradId})`}
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>

          </>
        )}

        {/* Clip controls, top-right of the CLIP (not the card), so they sit over
            the picture they act on and clear the overlay header above. Two
            capsules: the tools, then hold still. Play is kept apart because it
            is the one control that does not adjust the picture, it stops it.

            Shown once the panel is up (or once anything is off its default),
            matching where the wheel and pinch become magnifiers, so the idle
            full-bleed feed stays clean. The picture settings are in the
            condition because they persist across clips: a feed stuck at 0.25x
            or at +5 brightness must always carry the control that undoes it.
            Steps down below the "N new clips" banner while it spans the row
            under the header (src/lib/feed-notice-row.ts). */}
        {isActive && (splitMode || zoom > 1 || isPictureAdjusted(settings)) && (
          <div
            className="absolute right-3 z-20 flex flex-col items-end gap-2"
            style={{ top: `calc(4rem + var(${NOTICE_RIGHT_VAR}, 0px))` }}
          >
            {/* Magnify, speed, brightness, contrast. One capsule, one row per
                tool, each showing its glyph over its live value. Tapping a tool
                opens its -/+ stepper BESIDE it, not beneath it, and closes any
                other tool's.

                Magnify is in here rather than in a capsule of its own because
                it answers the same question as the other three ("how do I see
                this better?"), and a reader should not have to learn that one
                of the four works differently.

                Sideways matters: a stepper that expanded downward pushed the
                play button off the bottom of the clip in split mode, where the
                picture is only half the screen. Flying out to the left keeps
                the stack exactly five rows tall in every state, and keeps every
                tool one tap away instead of hiding three behind the open one.

                Every zoom route magnifies about the animal, so the feature you
                are studying stays centred as it grows. The other three write
                the shared video setting, so they hold across clips; brightness
                and contrast moved here off the side menu because they exist to
                make a murky clip readable, and a control you have to open a
                drawer to reach cannot be judged against the picture it is
                correcting. */}
            <div className="relative">
              <ClipControlGroup>
                {clipTools.map((tool, i) => (
                  <ClipControlButton
                    key={tool.id}
                    onClick={() => setOpenTool((cur) => (cur === tool.id ? null : tool.id))}
                    label={`${openTool === tool.id ? "Close" : "Adjust"} ${tool.name}, currently ${tool.value}`}
                    title={`Adjust ${tool.name}`}
                    divided={i > 0}
                    active={openTool === tool.id}
                    expanded={openTool === tool.id}
                  >
                    {tool.icon}
                    <span
                      aria-live="polite"
                      className="text-[9px] font-semibold leading-none tabular-nums"
                    >
                      {tool.value}
                    </span>
                  </ClipControlButton>
                ))}
              </ClipControlGroup>

              {clipTools.map((tool, i) =>
                openTool === tool.id ? (
                  <div
                    key={tool.id}
                    className="absolute right-full mr-2"
                    style={{ top: i * CONTROL_ROW_PX }}
                  >
                    <ClipControlGroup row>
                      <ClipControlButton
                        onClick={() => tool.step(-1)}
                        disabled={tool.atLimit(-1)}
                        label={`Decrease ${tool.name}`}
                        title={`Less ${tool.name}`}
                      >
                        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                          <path d="M3.5 8h9" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                        </svg>
                      </ClipControlButton>
                      <ClipControlButton
                        onClick={() => tool.step(1)}
                        disabled={tool.atLimit(1)}
                        label={`Increase ${tool.name}`}
                        title={`More ${tool.name}`}
                        divided
                        row
                      >
                        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                          <path d="M8 3.5v9M3.5 8h9" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                        </svg>
                      </ClipControlButton>
                    </ClipControlGroup>
                  </div>
                ) : null,
              )}
            </div>

            {/* Hold still. A deliberate pause leaves the frame clean (no scrim,
                no centre triangle): that overlay is for blocked autoplay, where
                the user has nothing else to press. */}
            <ClipControlGroup>
              <ClipControlButton
                onClick={() => {
                  const v = videoRef.current;
                  if (!v) return;
                  if (v.paused) v.play().catch(() => {});
                  else v.pause();
                }}
                label={videoPaused ? "Play the clip" : "Pause on this frame"}
                title={videoPaused ? "Play" : "Pause"}
              >
                {videoPaused ? (
                  <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
                    <path d="M4.5 2.8 13 8l-8.5 5.2Z" />
                  </svg>
                ) : (
                  <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
                    <rect x="4" y="3" width="3" height="10" rx="1.2" />
                    <rect x="9" y="3" width="3" height="10" rx="1.2" />
                  </svg>
                )}
              </ClipControlButton>
            </ClipControlGroup>
          </div>
        )}

        {/* Next clip, bottom-right of the CLIP, so leaving a clip is reachable
            from every state the clip can be in. Advancing used to live only
            inside the working panel ("Skip" in guess mode, "Next" on the
            reveal), which meant that with a rung gate open the only way past an
            animal you could not name was to hand-scroll the feed, and nothing
            on screen said so.

            Deliberately the OPPOSITE corner from the instrument stack. Those
            three capsules change the clip you are looking at; this one leaves
            it, and a navigation control sharing their column would invite a
            mis-tap out of a clip the viewer was still studying. Labelled rather
            than a bare glyph for the same reason the stack is not: it is the
            one control here whose cost is losing your place.

            Anchored to the frame's bottom edge, so it survives a sheet dragged
            tall (which pushes the top-16 stack out of a short clip half) and
            clears the 3px progress strip. Hidden once an answer is in, where
            the reveal's teal "Next" is the canonical advance and a second one
            would compete with it. */}
        {isActive && hasNext && !myAnswer && (
          <motion.button
            type="button"
            onClick={onAdvance}
            whileTap={reduceMotion ? undefined : { scale: 0.95 }}
            aria-label="Skip to the next clip"
            title="Next clip"
            className="absolute bottom-3 right-3 z-20 inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-white/15 bg-black/55 px-3.5 py-2 text-[11px] font-semibold uppercase tracking-wider text-white/85 backdrop-blur-sm transition-colors hover:bg-white/15 hover:text-white"
          >
            Next clip
            <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
              <path d="M3 3.4 10.2 8 3 12.6Z" />
              <rect x="11.4" y="3.2" width="2.2" height="9.6" rx="1.1" />
            </svg>
          </motion.button>
        )}

        {/* Soft "here's the fish" highlight, a gentle concentric ring that
            follows the creature along its bbox track for ~3s, then fades. No
            centre dot, so the fish stays visible inside it. The container is
            positioned each frame via translate3d (ringRef); the inner box
            handles the fade envelope + pulse. */}
        {highlight && hasBboxes && (
          <div
            key={highlight.key}
            ref={ringRef}
            aria-hidden="true"
            className="pointer-events-none absolute z-20"
            style={{ left: 0, top: 0 }}
          >
            <div className={highlight.short ? "fs-fish-pulse" : "fs-fish-follow"}>
              <span className="fs-fish-ring fs-fish-ring--outer" />
              <span className="fs-fish-ring fs-fish-ring--inner" />
            </div>
          </div>
        )}
      </div>

      {/* Clip metadata (depth · site · date) + the map now live in the idle
          bottom bar's LEFT "info pin", see the docked bar below. */}

      {/* Soft bottom gradient so the floating panel always reads over the video.
          Desktop centres the panel mid-screen so the bottom gradient just
          obscures the seabed, only render it on mobile, and keep it
          subtler so species near the lower edge stay visible. */}
      {!panelCollapsed && !isDesktop && (
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-1/4 bg-gradient-to-t from-black/40 via-black/10 to-transparent"
        />
      )}

      {/* Tap-away backdrop for the bottom-bar info popover: a tap on the clip
          closes it WITHOUT firing the tap-to-identify catcher (z-10). Gated on
          the same idle state as the bar so it never strands over a gate. */}
      {panelCollapsed && !hasTappedIdentify && !myAnswer && !shapeGateOpen && !bodyGateOpen && !(spotItActive && !myAnswer) && metaOpen && (
        <button
          type="button"
          aria-hidden="true"
          tabIndex={-1}
          onClick={() => setMetaOpen(false)}
          className="absolute inset-0 z-20 cursor-default"
        />
      )}

      {/* Collapsed pill, replaces the panel when minimized. Also hidden while a
          gate is open so the gate is the only box on screen. */}
      <AnimatePresence>
        {panelCollapsed && !hasTappedIdentify && !myAnswer && !shapeGateOpen && !bodyGateOpen && !(spotItActive && !myAnswer) && (
          <motion.div
            key="identify-bar"
            initial={reduceMotion ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 12 }}
            transition={TRANSITION.standard}
            // (3 Jun) Dark-themed docked bar matching the shape gate. Three
            // segments: the clip-info pin (left), the identify CTA (centre), and
            // the radar "locate the fish" ping (right).
            className="absolute inset-x-0 bottom-0 z-30 flex h-14 items-stretch border-t border-white/10 bg-navy-900/95 backdrop-blur"
          >
            {/* Clip-info pin (LEFT), tap for depth · site · date; tap the place
                name inside for the small map. */}
            {(snippet.depthM != null || snippet.site || snippet.recordingDatetime) && (
              <div className="relative flex shrink-0 items-stretch border-r border-white/10">
                <AnimatePresence>
                  {metaOpen && (
                    <motion.div
                      initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 6, scale: 0.96 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 6, scale: 0.96 }}
                      transition={reduceMotion ? { duration: 0 } : { duration: DURATION.standard, ease: EASE.enter }}
                      role="dialog"
                      aria-label="Where and when this clip was filmed"
                      className="absolute bottom-full left-0 mb-2 w-max max-w-[min(16rem,calc(100vw-1.5rem))] rounded-modal border border-white/15 bg-navy-900/95 p-2.5 text-[11px] font-medium text-white shadow-menu backdrop-blur"
                    >
                      <div className="flex flex-col items-start gap-1.5">
                        {snippet.depthM != null && (
                          <span className="inline-flex items-center gap-1.5">
                            <svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true" className="shrink-0 text-teal-300">
                              <path d="M8 1v11M8 12l-3-3M8 12l3-3" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
                              <path d="M2 14h12" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
                            </svg>
                            {Math.round(snippet.depthM)} m deep
                          </span>
                        )}
                        {snippet.site && (
                          hasLocation ? (
                            <button
                              type="button"
                              onClick={() => {
                                setMapOpen(true);
                                setMetaOpen(false);
                              }}
                              aria-label={`Show ${siteLabel(snippet.site)} on a map`}
                              className="-mx-1 inline-flex items-center gap-1.5 rounded-modal px-1 py-0.5 text-left text-teal-200 transition-colors hover:bg-white/10 hover:text-teal-100"
                            >
                              <svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true" className="shrink-0 text-teal-300">
                                <path d="M8 14s4.5-4 4.5-7.5a4.5 4.5 0 1 0-9 0C3.5 10 8 14 8 14Z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
                                <circle cx="8" cy="6.5" r="1.5" stroke="currentColor" strokeWidth="1.4" />
                              </svg>
                              <span className="underline decoration-teal-400/50 underline-offset-2">{siteLabel(snippet.site)}</span>
                              <svg width="11" height="11" viewBox="0 0 16 16" fill="none" aria-hidden="true" className="shrink-0 text-teal-400/80">
                                <path d="M6 3l5 5-5 5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                              </svg>
                            </button>
                          ) : (
                            <span className="inline-flex items-center gap-1.5">
                              <svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true" className="shrink-0 text-teal-300">
                                <path d="M8 14s4.5-4 4.5-7.5a4.5 4.5 0 1 0-9 0C3.5 10 8 14 8 14Z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
                                <circle cx="8" cy="6.5" r="1.5" stroke="currentColor" strokeWidth="1.4" />
                              </svg>
                              {siteLabel(snippet.site)}
                            </span>
                          )
                        )}
                        {(() => {
                          const d = snippet.recordingDatetime ? new Date(snippet.recordingDatetime) : null;
                          return d && !Number.isNaN(d.getTime()) ? (
                            <span className="inline-flex items-center gap-1.5">
                              <svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true" className="shrink-0 text-teal-300">
                                <rect x="2.5" y="3" width="11" height="11" rx="2" stroke="currentColor" strokeWidth="1.4" />
                                <path d="M2.5 6.5h11M6 1.5v3M10 1.5v3" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
                              </svg>
                              {d.toLocaleDateString("en-GB", { month: "short", year: "numeric" })}
                            </span>
                          ) : null;
                        })()}
                        {hasLocation && (
                          <span className="pt-0.5 text-[10px] text-white/45">Tap the place name for a map</span>
                        )}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
                <button
                  type="button"
                  onClick={() => setMetaOpen((o) => !o)}
                  aria-label={metaOpen ? "Hide where this clip was filmed" : "Show where this clip was filmed"}
                  aria-expanded={metaOpen}
                  className={[
                    "flex min-w-[52px] items-center justify-center px-4 transition-colors",
                    metaOpen ? "bg-teal-500/15 text-teal-200" : "text-teal-300 hover:bg-white/5",
                  ].join(" ")}
                >
                  {/* Map-pin glyph reads as "where was this filmed". */}
                  <svg width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                    <path d="M10 18s6-5.2 6-10a6 6 0 1 0-12 0c0 4.8 6 10 6 10Z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
                    <circle cx="10" cy="8" r="2.2" stroke="currentColor" strokeWidth="1.5" />
                  </svg>
                </button>
              </div>
            )}
            <button
              type="button"
              onClick={() => {
                setMetaOpen(false);
                setHasTappedIdentify(true);
                togglePanel(false);
                // Lead with the step-by-step shape flow, not the MCQ tiles.
                if (!myAnswer && !guessMode && !spotItActive && !bodyGateOpen) dispatch({ type: "openShapeGate" });
                try {
                  localStorage.setItem("fishspotter:hasIdentified", "1");
                } catch {}
              }}
              aria-label="Name this species (press H)"
              title="Press H to toggle"
              className="flex flex-1 items-center justify-center gap-2 px-5 text-sm font-semibold text-teal-50 transition-colors hover:bg-white/5"
            >
              <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true" className="text-teal-300">
                <path d="M2 8c2-3 5-4 8-4 1.6 0 2.8.4 3.8 1.1l1.7-1V11l-1.7-1c-1 .7-2.2 1.1-3.8 1.1-3 0-6-1-8-3z" />
                <circle cx="10" cy="7" r="0.9" fill="#17252A" />
              </svg>
              Tap to name species
              <svg width="11" height="11" viewBox="0 0 12 12" fill="none" aria-hidden="true" className="text-teal-300">
                <path d="M3 7.5L6 4.5L9 7.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
            {/* Radar ping (RIGHT), only after first loop when trace has gone */}
            {hasCompletedFirstLoop && bboxes.length > 0 && (
              <button
                type="button"
                onClick={handlePing}
                aria-label="Highlight where the fish is"
                className={[
                  "flex shrink-0 min-w-[52px] items-center justify-center px-4 border-l border-white/10 transition-colors",
                  pingActive
                    ? "bg-teal-500/20 text-teal-200"
                    : "text-teal-300/70 hover:bg-white/5 hover:text-teal-300",
                ].join(" ")}
              >
                {/* Concentric-ring sonar icon */}
                <svg width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                  <circle cx="10" cy="10" r="2.2" fill="currentColor" />
                  <circle cx="10" cy="10" r="5.5" stroke="currentColor" strokeWidth="1.4" opacity="0.6" />
                  <circle cx="10" cy="10" r="9" stroke="currentColor" strokeWidth="1.3" opacity="0.3" />
                </svg>
              </button>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Floating glass panel, Claude-style input or stats card. Hidden while a
          gate (shape or body) is open so only the gate box shows, not two. */}
      <AnimatePresence>
        {/* `isActive &&` on this and the three gates below is the split-screen
            half of the same rule the video already follows: a card that is no
            longer on stage stops driving the app. The overlays publish a GLOBAL
            split frame, but they are owned by ONE card, so a card left with a
            panel open while the feed scrolled past it went on holding the split
            for every other card, and the new clip rendered inset against a black
            band where a panel used to be. It was already reachable from the
            panel's own Skip; the Next clip control on the frame makes it the
            normal way to leave a clip, so it has to be right. Unmounting is
            enough: useSplitPanel publishes a closed frame on the way out, and the
            card's reducer state is untouched, so scrolling back restores the rung
            exactly where it was left. */}
        {isActive && !panelCollapsed && !shapeGateOpen && !(bodyGateOpen && !myAnswer) && !(spotItActive && !myAnswer) && (
          <SplitPanel
            ariaLabel={myAnswer ? "Your result for this clip" : "Name this species"}
            onFullVideo={() => togglePanel(true)}
            fullVideoLabel="Full video"
          >
            {/* Correct-answer pulse. Was a drop shadow on a floating card; on a
                flush split panel the equivalent is an inset ring on the seam,
                which reads at a glance without implying the panel is hovering
                over the clip. */}
            <AnimatePresence>
              {submitPulse === "correct" && (
                <motion.span
                  aria-hidden="true"
                  initial={reduceMotion ? false : { opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={TRANSITION.standard}
                  className="pointer-events-none absolute inset-0 z-30 ring-2 ring-inset ring-teal-500/65"
                />
              )}
            </AnimatePresence>
            {/* Desktop "Hide" gets its OWN row rather than floating over the
                content. Absolutely positioned it landed on top of whatever the
                panel's first row happened to be, which in guess mode was the
                submit arrow: two controls stacked in the same 32px corner. On a
                phone the sheet's grip strip already carries "Full video", so
                this row is desktop-only. */}
            <div className="hidden shrink-0 items-center justify-end px-4 pt-2 md:flex">
              <button
                type="button"
                onClick={() => togglePanel(true)}
                aria-label="Minimize panel to see video (press H)"
                title="Minimize, press H to toggle"
                className="inline-flex h-8 items-center gap-1 rounded-full bg-white/5 px-2 text-[10px] font-medium uppercase tracking-wider text-white/70 transition-colors hover:bg-white/15 hover:text-white"
              >
                <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
                  <path d="M2.5 6h7" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                </svg>
                Hide
              </button>
            </div>
            <div
              className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pt-8 pb-2 md:px-4 md:pt-1 md:pb-3"
              style={{ paddingBottom: `max(0.5rem, env(safe-area-inset-bottom))` }}
            >

              {!myAnswer ? (
                <div className="flex min-h-full flex-col">
                  {submitError && (
                    <p
                      id={`species-error-${snippet.id}`}
                      role="alert"
                      className="mb-1.5 text-[11px] font-medium text-red-300"
                    >
                      {submitError}
                    </p>
                  )}

                  {/* S2-T14 / (3 Jun): the MCQ candidate picker is now the
                       "skip to guess" fallback, gated behind guessMode, it is
                       no longer the first thing shown. The default identify path
                       is the step-by-step Spot It shape flow. The legacy free-text
                       input is still retained inside it via the DEGENERATE fallback. */}
                  {/* "Skip to guess" / "Pick from a list": a type-to-search box
                       with live, catalogue-grounded suggestions (SpeciesSuggestions
                       below), replaces the old OBIS MCQ photo grid. */}
                  {guessMode && (
                      <>
                        <div className="flex items-center gap-2 pb-2">
                          {/* S5-T10: visually-hidden label so the
                               input has a programmatic name, not just
                               a placeholder. */}
                          <label
                            htmlFor={`species-answer-${snippet.id}`}
                            className="sr-only"
                          >
                            Species name
                          </label>
                          <input
                            id={`species-answer-${snippet.id}`}
                            ref={inputRef}
                            type="text"
                            placeholder="What species is this?"
                            value={answerText}
                            onChange={(e) => setAnswerText(e.target.value)}
                            onFocus={() => {
                              try {
                                if (localStorage.getItem("fishspotter:inputHintSeen") !== "1") {
                                  setShowInputHint(true);
                                }
                              } catch {}
                            }}
                            onBlur={() => setShowInputHint(false)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                if (showInputHint) {
                                  setShowInputHint(false);
                                  try { localStorage.setItem("fishspotter:inputHintSeen", "1"); } catch {}
                                }
                                void handleConfirmAndAdvance();
                              }
                            }}
                            autoComplete="off"
                            aria-describedby={submitError ? `species-error-${snippet.id}` : undefined}
                            aria-invalid={!!submitError}
                            className="min-h-[36px] min-w-0 flex-1 border-0 bg-transparent px-1 text-sm text-white outline-none placeholder:text-white/40"
                            style={{ caretColor: "#3AAFA9" }}
                          />
                          <motion.button
                            type="button"
                            onClick={handleConfirmAndAdvance}
                            disabled={!answerText.trim() || submitting}
                            aria-busy={submitting}
                            aria-label="Submit answer"
                            whileTap={!submitting && answerText.trim() && !reduceMotion ? { scale: 0.93 } : undefined}
                            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-teal-500 text-navy-900 transition-colors hover:bg-teal-400 disabled:cursor-not-allowed disabled:bg-teal-500/30 disabled:text-navy-900/60"
                          >
                            {submitting ? (
                              <svg width="14" height="14" viewBox="0 0 14 14" className={reduceMotion ? undefined : "animate-spin"} aria-hidden="true">
                                <circle cx="7" cy="7" r="5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeDasharray="22" strokeDashoffset="16" />
                              </svg>
                            ) : (
                              <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
                                <path d="M7 11V3M7 3L3.5 6.5M7 3L10.5 6.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                              </svg>
                            )}
                          </motion.button>
                        </div>
                        <AnimatePresence>
                          {showInputHint && !answerText.trim() && (
                            <motion.p
                              key="hint"
                              initial={reduceMotion ? false : { opacity: 0 }}
                              animate={{ opacity: 1 }}
                              exit={{ opacity: 0 }}
                              transition={TRANSITION.micro}
                              className="pb-1.5 text-[10px] text-white/40"
                            >
                              Press ↵ to submit · Skip to pass
                            </motion.p>
                          )}
                        </AnimatePresence>
                        <SpeciesSuggestions
                          query={answerText}
                          submitting={submitting}
                          onSelect={(name) => {
                            if (!name.trim()) return;
                            void submitAndAdvance(() =>
                              handleSubmit({ answerText: name }),
                            );
                          }}
                        />
                      </>
                  )}

                  {status !== "loading" && !session && !showInputHint && (
                    <p className="pb-1.5 text-xs text-white/70">
                      You&apos;re spotting as a guest.{" "}
                      <Link
                        href={signUpHref}
                        className="text-teal-50 underline underline-offset-2"
                      >
                        Sign up
                      </Link>{" "}
                      to save your finds and streak.
                    </p>
                  )}
                  {status !== "loading" && (
                    <div className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1.5 pb-1.5 pt-2">
                      {/* UX-0: "Spot It" gate entry, opens the shape-class
                          silhouette grid. Sits alongside (not replacing) the
                          existing "Help me identify" wizard trigger. */}
                      <button
                        type="button"
                        onClick={() => dispatch({ type: "openShapeGate" })}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-teal-500/40 bg-teal-500/10 px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-teal-50 hover:border-teal-400 hover:bg-teal-500/20"
                      >
                        <svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                          <circle cx="8" cy="8" r="6.5" stroke="currentColor" strokeWidth="1.4"/>
                          <path d="M5 8h6M8 5v6" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round"/>
                        </svg>
                        Identify
                      </button>
                      {/* (10 Jun) WS-E: removed the standalone "Pick from a list"
                          entry. Field testers found the menu inconsistent, it
                          opened as photo tiles via Identify but as a type-in list
                          via this button. "Identify" (shape gate -> photo tiles)
                          is now the single, consistent entry. The type-in is still
                          reachable as a secondary fallback INSIDE the tile flow
                          (CandidateGate's "Pick from a list" -> MCQ), and the MCQ
                          degrades to free-text only when OBIS returns <2 candidates. */}
                      {/* (3 Jun fix) Single guided-ID entry is "Spot It" (above).
                          The older pre-submit "Help me identify" wizard trigger was
                          removed here, having both opened two concurrent guided
                          flows that could stack. Its post-submit counterpart,
                          "How to spot a [X] next time", went on 28 Aug, and the
                          whole wizard with it: the teaching now sits inline on
                          the reveal (diagnostic-mark rings + gallery) and on
                          /species/[slug]. */}
                      {hasLocation && (
                        <button
                          type="button"
                          onClick={() => setMapOpen(true)}
                          aria-label="Show where this clip was recorded on a map"
                          // F-PRESUBMIT-CTAS: ml-auto pushes this utility action
                          // to the far end of the row, separating it from the
                          // ID actions (Spot It / Help me identify). 44px target.
                          className="ml-auto inline-flex min-h-[44px] items-center gap-1 py-1.5 text-[10px] uppercase tracking-wider text-white/45 hover:text-white/80"
                        >
                          <svg width="11" height="11" viewBox="0 0 15 15" fill="none" aria-hidden="true" className="text-teal-500/80">
                            <path d="M7.5 1.5C5 1.5 3 3.4 3 5.9c0 3.4 4.5 7.6 4.5 7.6s4.5-4.2 4.5-7.6c0-2.5-2-4.4-4.5-4.4z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" fill="none" />
                            <circle cx="7.5" cy="5.9" r="1.5" fill="currentColor" />
                          </svg>
                          Where is this?
                        </button>
                      )}
                      {/* Q4-A-8: 44px touch target. Skip is the only way to
                          bypass a card without submitting, so it must be
                          tappable on mobile. Lives in this row's right cluster
                          (was its own top-right row, where it stacked under the
                          absolute Hide pill). */}
                      {hasNext && (
                        <button
                          type="button"
                          onClick={handleSkip}
                          className={[
                            "inline-flex min-h-[44px] items-center rounded-full px-3 py-2 text-[11px] font-medium uppercase tracking-wider text-white/55 transition-colors hover:bg-white/8 hover:text-white/90",
                            hasLocation ? "" : "ml-auto",
                          ].join(" ")}
                        >
                          Skip
                        </button>
                      )}
                    </div>
                  )}

                  {/* UX-1 (3 Jun): Rung 3 moved out of the panel into its own
                      draggable gate (CandidateGate), rendered at the article
                      level below, so the panel is hidden while it's open. */}
                </div>
              ) : !stats ? (
                // Answer recorded but the community stats haven't arrived yet
                // (loadStats runs after myAnswer is set). Show a brief scoring
                // placeholder instead of falling back to the Identify/Skip bar,
                // which used to flash here for a frame between submit and reveal.
                <div className="flex items-center justify-center gap-2 py-10 text-sm text-white/70">
                  <svg className="h-4 w-4 animate-spin motion-reduce:animate-none" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="2.5" strokeOpacity="0.25" />
                    <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
                  </svg>
                  Scoring your answer…
                </div>
              ) : (
                // min-h-full + flex: the docked panel is full height, so short
                // reveal content would otherwise leave the advance row floating
                // in the middle of a tall empty panel. This drops it to the
                // foot, matching where TileGate puts its own footer actions.
                <div className="flex min-h-full flex-col">
                <AnimatePresence mode="wait">
                  <motion.div
                    key={
                      myAnswer!.isCorrect === null
                        ? "pending"
                        : myAnswer!.isCorrect
                          ? "correct"
                          : revealPartial
                            ? "partial"
                            : "wrong"
                    }
                    initial={
                      reduceMotion ? false : revealWrong ? { x: 0 } : { scale: 0.96, opacity: 0 }
                    }
                    animate={
                      reduceMotion
                        ? { opacity: 1 }
                        : revealWrong
                          ? { x: [0, -8, 8, -6, 6, 0] }
                          : { scale: 1, opacity: 1 }
                    }
                    transition={revealWrong ? { duration: 0.36 } : spring.cheer}
                    {...(isActive ? { "data-tour": "reveal" } : {})}
                    className="flex flex-1 flex-col pb-2"
                  >
                    <RevealResult
                      chosenOption={myAnswer!.chosenOption}
                      isCorrect={myAnswer!.isCorrect}
                      stats={stats!.stats}
                      total={stats!.total}
                      reduceMotion={!!reduceMotion}
                      streakCurrent={rewardProgress?.streakCurrent}
                      streakAdvanced={rewardProgress?.streakAdvanced}
                      unlock={rewardProgress?.unlock}
                      pebblesEarned={rewardProgress?.pebblesEarned}
                      firstSighting={rewardProgress?.firstSighting}
                    />
                    {/* S7-T1: the reference species-gallery only makes sense
                         when a reference ID exists, it shows the staff answer's
                         photos + diagnostic marks. On no-reference clips we skip
                         the whole pane and let the +1 bonus chip carry the
                         messaging. The reference's common and scientific names
                         both come from the stats response ONLY.
                         The page props carry no staffAnswer (it is a label, so it
                         must not reach the browser before an answer), and the
                         stats route sends it only once this spotter's answer is
                         saved. If the stats fetch fails the gallery is skipped,
                         never filled in from anywhere else. */}
                    {(() => {
                      const referenceAnswer = stats!.staffAnswer ?? null;
                      if (referenceAnswer === null) return null;
                      const staffScientific = stats!.staffAnswerScientific ?? null;
                      return (
                        <>
                          {/* S2-T08 inline gallery, sits between the staff
                               answer line and the IdGuide trigger row.
                               SpeciesGallery hides itself silently when the
                               scientificName has no images (plaice larva,
                               catshark egg case) so the field-note sheet
                               remains the fallback for those species. */}
                          {staffScientific && (
                            <div className="mt-3">
                              {/* UX-4: diagnostic-mark rings on the reference photo.
                                  Returns null when no marks are authored yet, so
                                  SpeciesGallery below remains the fallback. */}
                              <AnnotatedSpeciesPhoto
                                scientificName={staffScientific}
                                commonName={referenceAnswer}
                              />
                              <SpeciesGallery
                                scientificName={staffScientific}
                                commonName={referenceAnswer}
                                size="thumb"
                              />
                              <p className="mt-1 text-[10px] text-white/60">
                                Photos: iNaturalist community, CC-licensed
                              </p>
                            </div>
                          )}
                        </>
                      );
                    })()}
                    {/* P0: guest "play before the wall", the reveal lands
                        first, THEN a soft, non-blocking ask to save it. The
                        guesses are already queued locally and carry in on
                        signup, so nothing is lost. */}
                    {status !== "loading" && !session && (
                      <div className="mt-3 rounded-modal border border-teal-500/30 bg-teal-500/10 p-3">
                        <p className="text-sm font-semibold text-teal-50">
                          {guestAnswerCount >= 3
                            ? `${guestAnswerCount} clips spotted as a guest`
                            : "Nice spot!"}
                        </p>
                        <p className="mt-0.5 text-xs text-white/70">
                          Create a free profile to keep your finds
                          {guestAnswerCount > 0 ? ` (${guestAnswerCount} so far)` : ""}, build a streak, and join the leaderboard.
                        </p>
                        <Link
                          href={signUpHref}
                          className="mt-2 inline-flex min-h-[44px] items-center justify-center rounded-full bg-teal-500 px-4 py-2 text-xs font-semibold text-navy-900 transition-colors hover:bg-teal-400"
                        >
                          Save my finds, sign up free
                        </Link>
                      </div>
                    )}
                    {(() => {
                      const farm = resolveFarmByDeployment(snippet.deployment);
                      if (!farm) return null;
                      // A small visual bridge from the clip to the farm whose kelp
                      // it was filmed under. Sits on the reveal (post-guess) so it
                      // never interrupts spotting; the in-flow route to /farms.
                      return (
                        <Link
                          href={`/farms/${farm.slug}`}
                          // No prefetch: the farm profile runs DB queries on
                          // render, and this is a deliberate low-frequency click,
                          // not a hot path. Prefetching it on every reveal would
                          // needlessly render the profile (and leak any of its
                          // render issues into the core feed loop).
                          prefetch={false}
                          className="mt-3 flex items-center gap-3 rounded-modal border border-teal-500/25 bg-teal-500/10 p-2.5 transition-colors hover:bg-teal-500/15"
                        >
                          {farm.media?.hero && (
                            /* eslint-disable-next-line @next/next/no-img-element -- local static asset */
                            <img
                              src={farm.media.hero.src}
                              alt=""
                              loading="lazy"
                              className="h-11 w-11 shrink-0 rounded-modal object-cover"
                            />
                          )}
                          <span className="min-w-0 flex-1">
                            <span className="block text-xs font-semibold text-teal-50">
                              Filmed at {farm.name}
                            </span>
                            <span className="block truncate text-[11px] text-white/60">
                              See the seaweed farm behind this clip
                            </span>
                          </span>
                          <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true" className="shrink-0 text-teal-300">
                            <path d="M6 3l5 5-5 5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                          </svg>
                        </Link>
                      );
                    })()}
                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5">
                      {hasLocation && (
                        <button
                          type="button"
                          onClick={() => setMapOpen(true)}
                          aria-label="Show where this clip was recorded on a map"
                          className="inline-flex min-h-[44px] items-center gap-1 py-1.5 text-[10px] uppercase tracking-wider text-white/70 hover:text-white/90"
                        >
                          <svg width="11" height="11" viewBox="0 0 15 15" fill="none" aria-hidden="true" className="text-teal-500/80">
                            <path d="M7.5 1.5C5 1.5 3 3.4 3 5.9c0 3.4 4.5 7.6 4.5 7.6s4.5-4.2 4.5-7.6c0-2.5-2-4.4-4.5-4.4z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" fill="none" />
                            <circle cx="7.5" cy="5.9" r="1.5" fill="currentColor" />
                          </svg>
                          Where is this?
                        </button>
                      )}
                    </div>
                    {/* Public clip discussion. Sits ABOVE the sticky advance row
                        so "Next" is never pushed out of reach, and renders
                        collapsed by default so reading it is opt-in. The server
                        gates the content on this spotter having answered (see
                        GET /api/comments, INV-1), so mounting it here is safe. */}
                    <CommentThread
                      snippetId={snippet.id}
                      signedIn={!!session}
                      isGuest={!!(session?.user as { isGuest?: boolean } | undefined)?.isGuest}
                      ageBand={(session?.user as { ageBand?: string } | undefined)?.ageBand}
                      signUpHref={signUpHref}
                    />
                    <div
                      className={`mt-auto flex items-center justify-between gap-2 pt-2 ${
                        hasNext
                          ? // T15: pin the advance row to the bottom of the
                            // reveal scroll so "Next" is always reachable on
                            // mobile without discovering an internal scroll.
                            "sticky bottom-0 z-10 -mx-3 border-t border-white/10 bg-navy-900 px-3 py-2 md:-mx-4 md:px-4"
                          : ""
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={editAnswer}
                          className="inline-flex min-h-[44px] items-center gap-1 text-[10px] uppercase tracking-wider text-white/70 hover:text-white/90"
                        >
                          <svg viewBox="0 0 14 14" className="h-3 w-3 text-teal-500/80" fill="none" aria-hidden="true">
                            <path d="M9.3 2.4l2.3 2.3-6.4 6.4-2.8.5.5-2.8z" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
                          </svg>
                          Edit answer
                        </button>
                        <Link href="/feed/browse" className="inline-flex min-h-[44px] items-center text-[10px] uppercase tracking-wider text-white/70 hover:text-white/90">
                          Video archive
                        </Link>
                      </div>
                      {hasNext ? (
                        <motion.button
                          type="button"
                          // Q4-A-10: this is now the canonical advance
                          // path. Triggers move-to-back via onAnswered
                          // AND scrolls to the next card via onAdvance.
                          onClick={handleAdvanceFromReveal}
                          whileTap={reduceMotion ? undefined : { scale: 0.95 }}
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-teal-500 px-4 py-2 text-sm font-semibold text-navy-900 hover:bg-teal-400"
                        >
                          Next
                          <svg width="12" height="12" viewBox="0 0 10 10" fill="none" aria-hidden="true">
                            <path d="M2 5h6M6 2.5L8.5 5L6 7.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                          </svg>
                        </motion.button>
                      ) : (
                        /* S2-T15: terminal CTA when there's no next clip. */
                        <Link
                          href="/leaderboard"
                          className="inline-flex items-center gap-1.5 rounded-full bg-teal-500 px-3 py-1.5 text-xs font-semibold text-navy-900 hover:bg-teal-400"
                        >
                          See leaderboard
                          <svg width="10" height="10" viewBox="0 0 10 10" fill="none" aria-hidden="true">
                            <path d="M2 5h6M6 2.5L8.5 5L6 7.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                          </svg>
                        </Link>
                      )}
                    </div>
                    {!hasNext && (
                      <div className="mt-3 rounded-card border border-white/12 bg-white/5 p-3 text-center">
                        <p className="text-xs font-semibold uppercase tracking-eyebrow text-teal-50">
                          You&apos;ve reached the end of the feed
                        </p>
                        <p className="mt-1 text-[11px] text-white/70">
                          Browse the archive to see what you missed, or start over.
                        </p>
                        <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
                          <Link
                            href="/feed/browse"
                            className="rounded-full border border-white/30 px-3 py-1 text-[11px] font-semibold text-white hover:border-teal-500"
                          >
                            Browse archive
                          </Link>
                          <Link
                            href="/feed"
                            className="rounded-full border border-white/30 px-3 py-1 text-[11px] font-semibold text-white hover:border-teal-500"
                          >
                            Start over
                          </Link>
                        </div>
                      </div>
                    )}
                  </motion.div>
                </AnimatePresence>
                </div>
              )}
            </div>
          </SplitPanel>
        )}
      </AnimatePresence>
      {hasLocation && (
        <MapModal
          open={mapOpen}
          onClose={() => setMapOpen(false)}
          lat={snippet.lat as number}
          lon={snippet.lon as number}
          site={`${siteLabel(snippet.site)} · ${snippet.deployment}`}
        />
      )}

      {/* UX-0: Shape-class gate overlay. Sits above z-20 panel at z-30.
          onSelectShape activates the candidate strip, with a shape, or null
          ("Not sure" → strip narrows the whole catalogue, never dead-ends).
          onSkip closes the gate to the MCQ fast path ("skip to guess").
          onClose dismisses AND collapses the panel (togglePanel(true), same
          as the panel's own Hide button), otherwise panelCollapsed was still
          false underneath, so the floating Identify/Where-is-this/Skip panel
          reappeared right after Close, reading as a stray box left behind.
          Collapsing here leaves a clean clip with the tap-to-identify catcher
          as the one consistent way back in, so open → close → tap → open
          loops indefinitely instead of stranding the user. */}
      {isActive && shapeGateOpen && (
        <ShapeGate
          onSelectShape={(shape) => {
            // Rung 2: if this class has a discriminating body-shape sub-split,
            // show the body gate next; otherwise go straight to the strip.
            dispatch({
              type: "selectShape",
              shape,
              hasSubSplit: !!(shape && bodyFormConfigFor(shape)),
            });
          }}
          onSkip={() => {
            // "Skip to guess", reveal the MCQ tile grid as the fallback.
            dispatch({ type: "skipToMcq" });
          }}
          onClose={() => {
            dispatch({ type: "closeShapeGate" });
            togglePanel(true);
          }}
        />
      )}

      {/* Rung 2: body-shape gate. Same draggable dark card as Rung 1; the clip
          keeps playing behind it. Picking a form seeds Rung 3's narrowing.
          Gated on !myAnswer (like Rung 3) so a species pick made from this
          gate's "Compare side by side" closes to the reveal instead of leaving
          the gate covering it. */}
      {isActive && bodyGateOpen && selectedShape && !myAnswer && (
        <BodyShapeGate
          shapeClass={selectedShape}
          onSelectForm={(key, value, values) => {
            dispatch({ type: "selectForm", seed: { key, value, values } });
          }}
          onPickSpecies={(name) =>
            void submitAndAdvance(() => handleSubmit({ answerText: name }))
          }
          submitting={submitting}
          onSkip={() => {
            dispatch({ type: "skipToMcq" });
          }}
          onClose={() => {
            // Same rationale as the Rung-1 ShapeGate's onClose above: collapse
            // the panel too, or the floating action panel reappears underneath.
            dispatch({ type: "closeBodyGate" });
            togglePanel(true);
          }}
          onBack={goToRung1}
          breadcrumb={[{ label: rungNav.shapeLabel, onClick: goToRung1 }]}
        />
      )}

      {/* Rung 3: the final pick, a draggable gate of candidate photos. Replaces
          the old in-panel strip; the panel is hidden while this is open. Gated on
          !myAnswer so it closes to the reveal once a guess is committed. */}
      {isActive && spotItActive && !myAnswer && (
        <CandidateGate
          snippetId={snippet.id}
          shapeClass={selectedShape}
          seed={formSeed ?? undefined}
          submitting={submitting}
          onPick={(name) =>
            void submitAndAdvance(() => handleSubmit({ answerText: name }))
          }
          onClose={() => {
            // Same rationale as the Rung-1 ShapeGate's onClose above: collapse
            // the panel too, or the floating action panel reappears underneath.
            dispatch({ type: "closeCandidates" });
            togglePanel(true);
          }}
          onBack={rungNav.rung2Applies ? goToRung2 : goToRung1}
          breadcrumb={[
            { label: rungNav.shapeLabel, onClick: goToRung1 },
            ...(rungNav.rung2Applies
              ? [{ label: rungNav.formLabel ?? "Any shape", onClick: goToRung2 }]
              : []),
          ]}
          onSkipToMCQ={() => {
            dispatch({ type: "skipToMcq" });
          }}
          ruledOut={ruledOut}
          onRuleOut={(scientificName) => dispatch({ type: "ruleOut", scientificName })}
          onRestore={(scientificName) => dispatch({ type: "restore", scientificName })}
          onRestoreAll={() => dispatch({ type: "restoreAll" })}
          coarse={
            selectedShape
              ? (() => {
                  // Submit the coarse shape class ("Fish") for shape-class credit
                  // when the user can't get to species. label captured so the
                  // closure stays type-safe (selectedShape is narrowed here).
                  const groupNoun =
                    selectedShape === "fish" && formSeed?.value
                      ? FISH_ZONE_COARSE_NOUN[formSeed.value as FishZone]
                      : undefined;
                  const noun = groupNoun || SHAPE_CLASS_COMMIT_NOUN[selectedShape];
                  return {
                    label: `It's just a ${noun}`,
                    onClick: () =>
                      void submitAndAdvance(() => handleSubmit({ answerText: noun })),
                  };
                })()
              : undefined
          }
        />
      )}
    </article>
  );
}
