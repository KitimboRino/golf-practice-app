import * as tf from "@tensorflow/tfjs";
import "@tensorflow/tfjs-backend-webgl";
import * as poseDetection from "@tensorflow-models/pose-detection";
import type { PoseFrame } from "./swingPhases";
import { roughPhases } from "./swingPhases";

// BlazePose (full) on the TF.js runtime, self-hosted (public/models/, precached
// in public/sw.js) rather than loaded from TF Hub/Kaggle, so the CSP's
// connect-src stays untouched and swing check works offline after the first
// load. Chosen over MoveNet for two things the measurements need: 3D "world"
// keypoints in metres (real shoulder and hip rotation, not a line's tilt in
// the picture) and heel/toe points.
const DETECTOR_URL = "/models/blazepose-detector/model.json";
const LANDMARK_URL = "/models/blazepose-landmark-full/model.json";

// Two passes. The first samples the whole clip coarsely to find the swing;
// the second fills in every frame from just before the top to just after
// impact, where the club moves fastest and a coarse sample misses impact.
const COARSE_FPS = 20;
const DENSE_FPS = 60;
const DENSE_LEAD_S = 0.12; // before the top
const DENSE_TAIL_S = 0.2; // after impact

let detectorPromise: Promise<poseDetection.PoseDetector> | null = null;

function getDetector(): Promise<poseDetection.PoseDetector> {
  if (!detectorPromise) {
    detectorPromise = (async () => {
      await tf.setBackend("webgl");
      await tf.ready();
      return poseDetection.createDetector(poseDetection.SupportedModels.BlazePose, {
        runtime: "tfjs",
        modelType: "full",
        // our own centred filter runs over the finished clip (lib/swingPhases.ts);
        // the built-in one is for live video and lags behind a fast downswing
        enableSmoothing: false,
        detectorModelUrl: DETECTOR_URL,
        landmarkModelUrl: LANDMARK_URL,
      });
    })().catch((e) => {
      detectorPromise = null; // let a later attempt retry rather than cache the failure
      throw e;
    });
  }
  return detectorPromise;
}

function seekTo(video: HTMLVideoElement, t: number): Promise<void> {
  return new Promise((resolve) => {
    const onSeeked = () => { video.removeEventListener("seeked", onSeeked); resolve(); };
    video.addEventListener("seeked", onSeeked);
    video.currentTime = t;
  });
}

// Chrome's MediaRecorder writes WebM without a duration in the header, so
// video.duration reads Infinity until the browser has scanned to the end.
// Seeking far past the end forces that scan; durationchange then reports the
// real length. Bounded by a timeout so a browser that never updates it can't
// hang the analysis — callers still clamp to MAX_CLIP_SECONDS.
function resolveDuration(video: HTMLVideoElement): Promise<void> {
  return new Promise((resolve) => {
    let finished = false;
    const done = () => {
      if (finished) return;
      finished = true;
      video.removeEventListener("durationchange", onChange);
      clearTimeout(timer);
      seekTo(video, 0).then(resolve);
    };
    const onChange = () => { if (isFinite(video.duration)) done(); };
    const timer = window.setTimeout(done, 2000);
    video.addEventListener("durationchange", onChange);
    video.currentTime = Number.MAX_SAFE_INTEGER;
  });
}

function loadVideo(blob: Blob): Promise<HTMLVideoElement> {
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.src = URL.createObjectURL(blob);
  return new Promise((resolve, reject) => {
    video.onloadedmetadata = () => {
      if (isFinite(video.duration)) resolve(video);
      else resolveDuration(video).then(() => resolve(video));
    };
    video.onerror = () => reject(new Error("Couldn't read the recorded clip"));
  });
}

// Recordings are 4s (SwingCheck's RECORD_MS); anything longer, or a duration
// that never resolved, is clamped so the frame loop always terminates.
const MAX_CLIP_SECONDS = 10;

// Decodes the recorded clip by seeking a hidden <video> frame by frame (not
// real-time playback) and running pose estimation on each sampled frame via
// an offscreen canvas. Record-then-analyze, not live — far more forgiving on
// a phone than running inference during capture itself.
export async function analyzeSwingVideo(
  blob: Blob,
  onProgress?: (pct: number) => void,
): Promise<PoseFrame[]> {
  const detector = await getDetector();
  const video = await loadVideo(blob);
  try {
    const duration = isFinite(video.duration)
      ? Math.min(video.duration, MAX_CLIP_SECONDS)
      : MAX_CLIP_SECONDS;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas unavailable");

    const poseAt = async (t: number): Promise<PoseFrame | null> => {
      await seekTo(video, t);
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const poses = await detector.estimatePoses(canvas, { flipHorizontal: false });
      const p = poses[0];
      if (!p) return null;
      return { keypoints: p.keypoints, keypoints3D: p.keypoints3D, t: t * 1000, h: canvas.height };
    };

    // pass 1 — coarse, whole clip. Progress 0–70%.
    const coarse: number[] = [];
    for (let t = 0; t < duration; t += 1 / COARSE_FPS) coarse.push(t);
    detector.reset();
    const frames: PoseFrame[] = [];
    for (let i = 0; i < coarse.length; i++) {
      const f = await poseAt(coarse[i]);
      if (f) frames.push(f);
      onProgress?.(Math.round(((i + 1) / coarse.length) * 70));
    }

    // pass 2 — dense, top to just after impact. Progress 70–100%.
    const rough = roughPhases(frames);
    if (rough) {
      const from = Math.max(0, frames[rough.top].t / 1000 - DENSE_LEAD_S);
      const to = Math.min(duration, frames[rough.impact].t / 1000 + DENSE_TAIL_S);
      const have = new Set(frames.map((f) => Math.round(f.t)));
      const dense: number[] = [];
      for (let t = from; t <= to; t += 1 / DENSE_FPS) {
        if (!have.has(Math.round(t * 1000))) dense.push(t);
      }
      detector.reset();
      for (let i = 0; i < dense.length; i++) {
        const f = await poseAt(dense[i]);
        if (f) frames.push(f);
        onProgress?.(70 + Math.round(((i + 1) / dense.length) * 30));
      }
      frames.sort((a, b) => a.t - b.t);
    }
    onProgress?.(100);
    return frames;
  } finally {
    URL.revokeObjectURL(video.src);
  }
}

// Several snapshots from one decode of the clip (the P1–P10 strip).
export async function frameThumbnails(blob: Blob, tSeconds: number[], maxWidth = 160): Promise<string[]> {
  const video = await loadVideo(blob);
  try {
    const scale = maxWidth / video.videoWidth;
    const canvas = document.createElement("canvas");
    canvas.width = maxWidth;
    canvas.height = Math.round(video.videoHeight * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas unavailable");
    const out: string[] = [];
    for (const t of tSeconds) {
      await seekTo(video, t);
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      out.push(canvas.toDataURL("image/jpeg", 0.7));
    }
    return out;
  } finally {
    URL.revokeObjectURL(video.src);
  }
}
