"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { CueLine } from "@/components/Metrics";
import { PlayerForm } from "@/components/PlayerForm";
import { usePlayers } from "@/components/PlayerProvider";
import { Button, PageTitle, Panel, SectionTitle, Segmented } from "@/components/ui";
import { ViewPicker, viewNote } from "@/components/live/ViewPicker";
import { NativeCapture } from "@/components/NativeCapture";
import { Strobe } from "@/components/viz/SwingFigures";
import { SOFTBALL_11, SOFTBALL_12 } from "@/engine/ballflight";
import type { CameraView } from "@/engine/types";
import { analyzeVideo, MAX_VIDEO_SECONDS, VideoFormatError, type VideoAnalysisResult } from "@/live/videoAnalyzer";
import { sessionSpeech } from "@/native/announce";
import { nativeCapture, type GapperCapturePlugin, type NativeRecording } from "@/native/capture";
import { speak } from "@/native/speak";
import { compactPose, db, uid } from "@/lib/store/db";
import type { Bat, Session, SwingRecord } from "@/lib/store/types";

type Stage = "choose" | "camera" | "processing" | "done" | "error";
const SLOWMO: { value: "1" | "4" | "8"; label: string }[] = [
  { value: "1", label: "Normal" },
  { value: "4", label: "120 fps · 4×" },
  { value: "8", label: "240 fps · 8×" },
];

function SpeedLine({ m }: { m: SwingRecord["analysis"]["metrics"] }) {
  const ev = m.exitVelocity;
  const bat = m.batSpeed;
  if (!ev || ev.source === "unavailable" || ev.value === null) return null;
  return (
    <span className="mt-1 block text-[13px] text-optic">
      Exit velo {Math.round(ev.value)} mph
      {bat && bat.source !== "unavailable" && bat.value !== null ? ` · bat ${Math.round(bat.value)} mph` : ""}
    </span>
  );
}

export default function RecordPage() {
  const { ready, player, settings, savePlayer, updateSettings } = usePlayers();
  const [stage, setStage] = useState<Stage>("choose");
  const [view, setView] = useState<CameraView>(settings.lastView);
  const [bats, setBats] = useState<Bat[]>([]);
  const [batId, setBatId] = useState<string>("");
  const [slowMo, setSlowMo] = useState<"1" | "4" | "8">("1");
  const [ballSize, setBallSize] = useState<"12" | "11">("12");
  const [note, setNote] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [progress, setProgress] = useState({ f: 0, stage: "" });
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<{ result: VideoAnalysisResult; swings: SwingRecord[] } | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  // Gapper's own 240 fps camera, when running inside the iOS app.
  // (The page renders nothing until the player store is ready, so server and first client render still match.)
  const [cam] = useState<GapperCapturePlugin | null>(() => nativeCapture());

  useEffect(() => {
    if (!player) return;
    db.bats(player.id).then(setBats).catch(() => setBats([]));
  }, [player]);

  useEffect(() => () => abortRef.current?.abort(), []);

  async function run(f: File, factor: number, retried = false, native: NativeRecording | null = null) {
    if (!player) return;
    setFile(f);
    setError(null);
    setSaved(null);
    if (!retried) setNote(null);
    setStage("processing");
    setProgress({ f: 0, stage: "Opening your video…" });
    await updateSettings({ lastView: view });
    const ac = new AbortController();
    abortRef.current = ac;
    try {
      const prior = (await db.swingsForPlayer(player.id)).slice(0, 5).map((s) => s.analysis.metrics);
      const result = await analyzeVideo({
        file: f,
        view,
        hand: player.hand,
        heightIn: player.heightIn,
        quality: settings.modelQuality,
        slowMo: factor,
        previous: () => prior,
        onProgress: (fr, st) => setProgress({ f: fr, stage: st }),
        signal: ac.signal,
        videoEl: videoRef.current,
        ball: ballSize === "11" ? SOFTBALL_11 : SOFTBALL_12,
        certification: bats.find((b) => b.id === batId)?.certification,
        batLengthIn: bats.find((b) => b.id === batId)?.lengthIn ?? null,
        capture: native?.meta ?? null,
      });
      (window as unknown as { __swingiqVideo?: unknown }).__swingiqVideo = {
        ...result.debug,
        fps: result.fps,
        coverage: result.coverage,
        timeBaseFix: result.timeBaseFix,
      };
      // The pitch's fall says the slow-motion setting was wrong: fix it and go again (once).
      if (result.timeBaseFix && !retried && !native) {
        const nf = factor * result.timeBaseFix;
        if ([1, 2, 4, 8, 16].includes(nf)) {
          if (nf === 1 || nf === 4 || nf === 8) setSlowMo(String(nf) as "1" | "4" | "8");
          setNote(nf === 1 ? "That video was normal speed, so it was re-analyzed as normal speed." : `That video was ${nf}× slow motion, so it was re-analyzed at ${nf}×.`);
          abortRef.current = null;
          return run(f, nf, true, null);
        }
      }
      const records: SwingRecord[] = [];
      if (result.swings.length) {
        const scores = result.swings.map((s) => s.analysis.score.overall).filter((x): x is number => x !== null);
        const sess: Session = {
          id: uid(),
          playerId: player.id,
          kind: "video",
          view,
          startedAt: Date.now(),
          endedAt: Date.now(),
          swingCount: result.swings.length,
          bestScore: scores.length ? Math.max(...scores) : null,
          avgScore: scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null,
          cameraFps: Math.round(result.fps),
          poseFps: Math.round(result.fps * result.coverage),
          batId: batId || null,
          notes: native ? `Gapper camera · ${native.meta.format.fps} fps` : f.name ? `Video: ${f.name.slice(0, 80)}` : "",
        };
        await db.saveSession(sess);
        for (const [i, s] of result.swings.entries()) {
          const rec: SwingRecord = {
            id: uid(),
            sessionId: sess.id,
            playerId: player.id,
            n: i + 1,
            at: Date.now(),
            view,
            hand: player.hand,
            analysis: s.analysis,
            pose: compactPose(s.pose),
            frameSize: s.frameSize,
            clipFrames: settings.keepClips ? s.clip.length : 0,
            batId: batId || null,
            source: "video",
            slowMo: native ? 1 : factor,
          };
          await db.saveSwing(rec);
          if (settings.keepClips && s.clip.length) await db.saveClip({ swingId: rec.id, frames: s.clip });
          records.push(rec);
        }
      }
      setSaved({ result, swings: records });
      // Filmed with Gapper's camera: the phone is on a stand facing the hitter, so read the numbers out loud.
      if (native) speak(sessionSpeech(result.swings.map((s) => s.analysis.metrics)), settings);
      setStage("done");
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") {
        setStage("choose");
        return;
      }
      setError(
        e instanceof VideoFormatError
          ? `${e.message} On iPhone, try Safari, or set Settings › Camera › Formats to "Most Compatible" and record again.`
          : `Something went wrong while analyzing the video. ${e instanceof Error ? e.message : ""}`,
      );
      setStage("error");
    } finally {
      abortRef.current = null;
    }
  }

  async function onNativeDone(r: NativeRecording) {
    setStage("processing");
    setProgress({ f: 0, stage: "Opening your recording…" });
    try {
      const blob = await (await fetch(r.url)).blob();
      const f = new File([blob], `gapper-${Date.now()}.mov`, { type: blob.type || "video/quicktime" });
      setSlowMo("1");
      await run(f, 1, false, r);
    } catch {
      setError("Couldn't open the recording from the camera.");
      setStage("error");
    }
  }

  function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (f) run(f, Number(slowMo));
  }

  if (!ready) return null;

  if (!player) {
    return (
      <div className="animate-rise pb-8">
        <PageTitle title="Record a swing" pillar="record" />
        <Panel className="p-5">
          <h2 className="head mb-4 text-lg">First, who&apos;s hitting?</h2>
          <PlayerForm onSave={savePlayer} submitLabel="Save and continue" />
        </Panel>
      </div>
    );
  }

  return (
    <div className="animate-rise pb-8">
      <PageTitle title="Record a swing" pillar="record" sub="Film it or upload it. Gapper goes through every frame for the most accurate read." />

      {stage === "camera" && cam && <NativeCapture plugin={cam} onDone={onNativeDone} onCancel={() => setStage("choose")} say={(t) => speak(t, settings)} />}

      {stage === "choose" && (
        <>
          {cam && (
            <button
              type="button"
              onClick={() => setStage("camera")}
              className="press mb-3 flex min-h-[5.5rem] w-full items-center gap-4 rounded-2xl bg-optic px-5 py-4 text-left text-optic-ink"
            >
              <svg width="30" height="30" viewBox="0 0 30 30" aria-hidden="true">
                <circle cx="15" cy="15" r="11" fill="none" stroke="currentColor" strokeWidth="2.6" />
                <circle cx="15" cy="15" r="5" fill="currentColor" />
              </svg>
              <span>
                <span className="display block text-[1.35rem] leading-tight">Record at 240 fps</span>
                <span className="block text-[13px] font-semibold opacity-75">Gapper&apos;s high-speed camera · exit velo and bat speed, real speed, no slo-mo setting</span>
              </span>
            </button>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <label htmlFor="up-input" className="press flex min-h-[5.5rem] cursor-pointer items-center gap-4 rounded-2xl bg-optic px-5 py-4 text-optic-ink shadow-[inset_0_1px_0_rgb(255_255_255/0.45),0_14px_34px_-18px_rgb(196_241_53/0.22)]">
              <svg width="30" height="30" viewBox="0 0 30 30" aria-hidden="true">
                <path d="M15 20V5M9 11l6-6 6 6" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M4 19v5a2 2 0 0 0 2 2h18a2 2 0 0 0 2-2v-5" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
              </svg>
              <span>
                <span className="display block text-[1.35rem] leading-tight">Upload a video</span>
                <span className="block text-[13px] font-semibold opacity-75">Slo-mo clips also get exit velo and bat speed · up to {MAX_VIDEO_SECONDS} s</span>
              </span>
            </label>
            <input id="up-input" type="file" accept="video/*" className="sr-only" onChange={onPick} aria-label="Upload a video" />
            <label htmlFor="rec-input" className="press surface flex min-h-[5.5rem] cursor-pointer items-center gap-4 rounded-2xl px-5 py-4 hover:border-chalk-3">
              <svg width="30" height="30" viewBox="0 0 30 30" aria-hidden="true">
                <rect x="2" y="7" width="19" height="16" rx="3" fill="none" stroke="currentColor" strokeWidth="2.4" />
                <path d="M21 13l7-4v12l-7-4z" fill="currentColor" />
              </svg>
              <span>
                <span className="display block text-[1.35rem] leading-tight">Record with camera</span>
                <span className="block text-[13px] text-chalk-3">Opens your phone&apos;s camera at normal speed</span>
              </span>
            </label>
            <input id="rec-input" type="file" accept="video/*" capture="environment" className="sr-only" onChange={onPick} />
          </div>

          <SectionTitle>About the clip</SectionTitle>
          <div>
            <span className="mb-2 block text-sm text-chalk-2">Where was the camera?</span>
            <ViewPicker value={view} onChange={setView} hand={player.hand} />
            <p className="mt-2 text-[13px] text-chalk-3">{viewNote(view)}</p>
          </div>

          <div className="mt-6">
            <span className="mb-2 block text-sm text-chalk-2">Was it filmed in slow motion?</span>
            <Segmented label="Slow motion" value={slowMo} onChange={setSlowMo} options={SLOWMO} />
            <p className="mt-2 text-[13px] text-chalk-3">
              Slo-mo is what unlocks exit velo and bat speed. iPhone: Settings › Camera › Record Slo-mo shows 120 or 240 fps. If you pick wrong, Gapper notices from how
              the pitch falls and fixes it.
            </p>
          </div>

          <div className="mt-6">
            <span className="mb-2 block text-sm text-chalk-2">Ball</span>
            <Segmented
              label="Ball size"
              value={ballSize}
              onChange={setBallSize}
              options={[
                { value: "12", label: '12" ball' },
                { value: "11", label: '11" ball' },
              ]}
            />
          </div>

          {bats.length > 0 && (
            <div className="mt-6">
              <label htmlFor="rbat" className="mb-2 block text-sm text-chalk-2">Bat</label>
              <select id="rbat" value={batId} onChange={(e) => setBatId(e.target.value)} className="min-h-12 w-full rounded-xl border border-line-2 bg-night-2 px-3 text-[16px] text-chalk">
                <option value="">Not tracking a bat</option>
                {bats.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.brand} {b.model}
                    {b.weightOz ? ` · ${b.weightOz} oz` : ""}
                  </option>
                ))}
              </select>
            </div>
          )}

          <SectionTitle>Filming tips</SectionTitle>
          <div className="grid gap-3 md:grid-cols-2">
          <Panel className="p-4">
            <p className="head text-[15px]">For the best read</p>
            <ul className="mt-2 space-y-1.5 text-[14px] text-chalk-2">
              <li>Whole body in the picture, head to shoes, phone held still or on a tripod.</li>
              <li>Side view, facing your chest, gives the most numbers.</li>
              <li>One to a few swings per video. Longer videos take longer to analyze.</li>
              <li>For live feedback on every swing in the cage, use <Link href="/live" className="text-optic">Live session</Link> instead.</li>
            </ul>
          </Panel>

          <Panel boxed className="p-4">
            <p className="head text-[15px] text-optic">For exit velo and bat speed</p>
            <ul className="mt-2 space-y-1.5 text-[14px] text-chalk-2">
              <li>Film in the Camera app&apos;s Slo-mo mode, then tap Upload a video here (the Record button above can&apos;t shoot slo-mo).</li>
              <li>Phone on a stand or fence, not in your hand.</li>
              <li>Side view, 10 to 15 feet from the plate, about waist high.</li>
              <li>Get the pitch coming in and 4 to 6 feet in front of the plate in the shot.</li>
              <li>Daylight or bright lights. Dim light blurs the ball.</li>
            </ul>
            <Link href="/guide#speed" className="mt-2 inline-block text-[14px] text-optic">Full filming guide</Link>
          </Panel>
          </div>
        </>
      )}

      <div className={stage === "processing" ? "" : "hidden"}>
        <div className="stage relative overflow-hidden rounded-2xl">
          <video ref={videoRef} className="relative max-h-[52dvh] w-full object-contain" muted playsInline aria-label="Your video, playing slowed down while it's analyzed" />
          {/* A scan line sweeping the clip while frames are tracked. */}
          <span className="pointer-events-none absolute inset-x-0 top-0 h-full overflow-hidden motion-reduce:hidden" aria-hidden="true">
            <span className="scan absolute inset-x-0 h-16 bg-gradient-to-b from-transparent via-optic/10 to-transparent" />
          </span>
          <span className="absolute left-3 top-3 flex items-center gap-2 rounded-md bg-night/75 px-2.5 py-1 text-[12px] font-bold text-chalk backdrop-blur-sm">
            <span className="h-2 w-2 animate-pulse rounded-full bg-optic" aria-hidden="true" />
            Analyzing
          </span>
        </div>
        <div className="mt-5" role="status" aria-live="polite">
          <div className="flex items-end justify-between gap-4">
            <div className="min-w-0">
              <p className="label">Reading every frame</p>
              <p className="mt-1 text-[15px] text-chalk">{progress.stage}</p>
            </div>
            <span className="jumbo text-[2.8rem] text-optic">
              {Math.round(progress.f * 100)}
              <span className="text-[1.2rem] text-chalk-3">%</span>
            </span>
          </div>
          <div className="mt-3 h-1 overflow-hidden rounded-full bg-night-4" aria-hidden="true">
            <div className="h-full rounded-full bg-optic transition-[width] duration-200" style={{ width: `${Math.round(progress.f * 100)}%` }} />
          </div>
          <p className="mt-3 text-[13px] text-chalk-3">Plays slowed down so every frame gets tracked. Keep this screen open.</p>
        </div>
        <Button variant="ghost" className="mt-5" onClick={() => abortRef.current?.abort()}>Cancel</Button>
      </div>

      {stage === "done" && saved && (
        <div>
          {saved.swings.length > 0 ? (
            <>
              <p className="label flex items-center gap-2 text-optic">
                <span className="h-2 w-2 rounded-full bg-optic" aria-hidden="true" />
                Done
              </p>
              <h2 className="display t-m mt-1">
                {saved.swings.length} {saved.swings.length === 1 ? "swing" : "swings"} analyzed
              </h2>
              {note && <p className="mt-1 text-[13px] text-optic">{note}</p>}
              <p className="mt-1 text-[13px] text-chalk-3">
                Processed from video at {Math.round(saved.result.fps)} fps ({Math.round(saved.result.coverage * 100)}% of frames tracked)
                {saved.result.heardAudio ? ", contact from the video's sound" : ""}.{saved.result.truncated ? ` Only the first ${MAX_VIDEO_SECONDS} s were analyzed.` : ""}
              </p>
              <ol className="mt-5 space-y-3">
                {saved.swings.map((s) => (
                  <li key={s.id}>
                    <Link href={`/swings/${s.id}`} className="stage press flex items-center gap-4 overflow-hidden rounded-2xl py-3 pl-3 pr-4 hover:border-line-2">
                      <span className="h-24 w-[4.8rem] shrink-0">
                        <Strobe pose={s.pose} phases={s.analysis.phases} size={s.frameSize} hand={s.hand} handPath={s.analysis.handPath} className="h-full w-full" />
                      </span>
                      <span className="w-14 shrink-0">
                        <span className="jumbo block text-[2.6rem] text-chalk">{s.analysis.score.overall ?? "—"}</span>
                        <span className="mt-1 block text-[10px] font-bold uppercase tracking-[0.08em] text-chalk-3">Score</span>
                      </span>
                      <span className="min-w-0 flex-1">
                        <CueLine cue={s.analysis.cue} />
                        <SpeedLine m={s.analysis.metrics} />
                      </span>
                      <span className="text-chalk-3" aria-hidden="true">›</span>
                    </Link>
                  </li>
                ))}
              </ol>
            </>
          ) : (
            <Panel variant="stage" className="relative overflow-hidden p-5">
              <span className="absolute inset-y-5 left-0 w-[3px] rounded-r bg-amber" aria-hidden="true" />
              <p className="label text-amber">No swing found</p>
              <h2 className="title mt-1.5">No swing found in that video</h2>
              <ul className="mt-2 space-y-1.5 text-[14px] text-chalk-2">
                <li>Make sure your whole body, including your shoes, stays in the picture.</li>
                <li>If it was filmed in slow motion, pick 4× or 8× and try again.</li>
                <li>Practice swings at half speed don&apos;t count as swings.</li>
              </ul>
              {file && slowMo === "1" && (
                <Button variant="ghost" className="mt-4" onClick={() => { setSlowMo("4"); run(file, 4); }}>
                  Try again as slow motion (4×)
                </Button>
              )}
            </Panel>
          )}
          <div className="mt-6 flex flex-wrap gap-3">
            <Button onClick={() => setStage("choose")}>Record another</Button>
            <Link href="/swings" className="inline-flex min-h-11 items-center rounded-xl border border-line px-4 text-[15px] hover:bg-night-3">My Swings</Link>
          </div>
        </div>
      )}

      {stage === "error" && (
        <div role="alert" className="stage relative overflow-hidden rounded-2xl px-5 pb-6 pt-5">
          <span className="absolute inset-y-5 left-0 w-[3px] rounded-r bg-stitch" aria-hidden="true" />
          <p className="label text-stitch">Hold up</p>
          <h2 className="title mt-1.5">Couldn&apos;t analyze that video</h2>
          <p className="mt-2 max-w-prose text-[14px] leading-relaxed text-chalk-2">{error}</p>
          <Button className="mt-5" onClick={() => setStage("choose")}>Try another video</Button>
        </div>
      )}
    </div>
  );
}
