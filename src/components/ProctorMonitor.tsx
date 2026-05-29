import { useEffect, useRef, useState } from "react";
import * as faceapi from "@vladmandic/face-api";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Camera, CameraOff, AlertTriangle } from "lucide-react";

const MODEL_URL = "https://cdn.jsdelivr.net/npm/@vladmandic/face-api/model";
const DETECTION_INTERVAL_MS = 3000;
const SNAPSHOT_INTERVAL_MS = 10000;
// Throttle DB log writes for the same event type
const LOG_THROTTLE_MS = 8000;

interface Props {
  attemptId: string;
}

export function ProctorMonitor({ attemptId }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const lastLoggedRef = useRef<Record<string, number>>({});
  const [status, setStatus] = useState<"loading" | "active" | "denied" | "error">("loading");
  const [faceCount, setFaceCount] = useState<number | null>(null);

  const logEvent = async (event_type: string, details?: string) => {
    const now = Date.now();
    const last = lastLoggedRef.current[event_type] ?? 0;
    if (now - last < LOG_THROTTLE_MS) return;
    lastLoggedRef.current[event_type] = now;
    await supabase.from("proctoring_events").insert({ attempt_id: attemptId, event_type, details: details ?? null });
  };

  const uploadSnapshot = async () => {
    const video = videoRef.current;
    if (!video || video.readyState < 2) return;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth || 320;
    canvas.height = video.videoHeight || 240;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const blob: Blob | null = await new Promise((res) => canvas.toBlob((b) => res(b), "image/jpeg", 0.6));
    if (!blob) return;
    const path = `${attemptId}/${Date.now()}.jpg`;
    const { error } = await supabase.storage.from("proctor-snapshots").upload(path, blob, {
      contentType: "image/jpeg",
      upsert: false,
    });
    if (error) {
      console.error("snapshot upload failed", error);
      return;
    }
    await supabase.from("proctoring_events").insert({
      attempt_id: attemptId,
      event_type: "snapshot",
      details: path,
    });
  };

  useEffect(() => {
    let cancelled = false;
    let detectTimer: ReturnType<typeof setInterval> | null = null;
    let snapTimer: ReturnType<typeof setInterval> | null = null;

    (async () => {
      try {
        // 1. Get webcam
        const stream = await navigator.mediaDevices.getUserMedia({ video: { width: 320, height: 240 }, audio: false });
        if (cancelled) { stream.getTracks().forEach((t) => t.stop()); return; }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }

        // 2. Load tiny face detector
        await faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL);
        if (cancelled) return;
        setStatus("active");

        // 3. Periodic detection
        const options = new faceapi.TinyFaceDetectorOptions({ inputSize: 224, scoreThreshold: 0.5 });
        detectTimer = setInterval(async () => {
          if (!videoRef.current || videoRef.current.readyState < 2) return;
          try {
            const results = await faceapi.detectAllFaces(videoRef.current, options);
            setFaceCount(results.length);
            if (results.length === 0) {
              logEvent("no_face", "No face detected in webcam frame");
            } else if (results.length > 1) {
              logEvent("multiple_faces", `${results.length} faces detected`);
              toast.warning(`${results.length} faces detected — flagged.`);
            }
          } catch (e) {
            console.error("Face detection error", e);
          }
        }, DETECTION_INTERVAL_MS);

        // 3b. Periodic snapshot upload for live admin monitoring
        snapTimer = setInterval(() => { uploadSnapshot().catch(console.error); }, SNAPSHOT_INTERVAL_MS);

        // 4. Detect camera stop (e.g. user revokes permission)
        stream.getVideoTracks()[0]?.addEventListener("ended", () => {
          logEvent("camera_blocked", "Webcam stream ended");
          setStatus("denied");
        });
      } catch (err) {
        console.error(err);
        setStatus("denied");
        logEvent("camera_blocked", err instanceof Error ? err.message : "Webcam permission denied");
        toast.error("Webcam access is required for proctoring.");
      }
    })();

    // Tab visibility
    const onVisibility = () => {
      if (document.hidden) {
        logEvent("tab_switch", "Tab/window switched");
        toast.warning("Tab switching detected — flagged.");
      }
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      cancelled = true;
      if (detectTimer) clearInterval(detectTimer);
      if (snapTimer) clearInterval(snapTimer);
      document.removeEventListener("visibilitychange", onVisibility);
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attemptId]);

  return (
    <div className="fixed bottom-4 right-4 z-50 w-48 overflow-hidden rounded-lg border bg-card shadow-lg">
      <div className="relative aspect-[4/3] bg-black">
        <video ref={videoRef} className="h-full w-full object-cover" muted playsInline />
        {status !== "active" && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/70 text-xs text-white">
            {status === "loading" && "Initializing camera…"}
            {status === "denied" && <span className="flex items-center gap-1"><CameraOff className="h-3 w-3" /> Camera blocked</span>}
            {status === "error" && "Camera error"}
          </div>
        )}
      </div>
      <div className="flex items-center justify-between px-2 py-1.5 text-xs">
        <span className="flex items-center gap-1 text-muted-foreground">
          <Camera className="h-3 w-3" /> Proctored
        </span>
        {faceCount !== null && faceCount !== 1 && (
          <span className="flex items-center gap-1 text-destructive">
            <AlertTriangle className="h-3 w-3" /> {faceCount === 0 ? "No face" : `${faceCount} faces`}
          </span>
        )}
      </div>
    </div>
  );
}
