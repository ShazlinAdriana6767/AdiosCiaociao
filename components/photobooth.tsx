"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Camera,
  ImagePlus,
  Download,
  Save,
  RotateCcw,
  Plus,
  Minus,
  Trash2,
  Move,
  Heart,
  Mail,
  Upload,
  FolderHeart,
  Sticker,
  FlipHorizontal,
} from "lucide-react";
import { Button, IconButton, SectionTitle, Field, FormError } from "./ui";
import { canvasBlob, downloadBlob } from "@/lib/backend";
import type { World } from "@/lib/use-world";
import { today, uuid, within } from "@/lib/model";

type Template = "lace" | "dots" | "midnight" | "garden";
type Layer = {
  id: string;
  type: "symbol" | "text" | "image";
  value: string;
  x: number;
  y: number;
  scale: number;
  rotation: number;
  color: string;
};
const presets: Record<
  Template,
  { name: string; bg: string; frame: string; ink: string; line: string }
> = {
  lace: {
    name: "Antique lace",
    bg: "#efe5cc",
    frame: "#fff9e8",
    ink: "#74524d",
    line: "#b59c7a",
  },
  dots: {
    name: "Blush polka dot",
    bg: "#eed7df",
    frame: "#fef9ed",
    ink: "#633e50",
    line: "#a95d78",
  },
  midnight: {
    name: "Midnight ribbon",
    bg: "#29232a",
    frame: "#dfcbd0",
    ink: "#f4dce4",
    line: "#9b829b",
  },
  garden: {
    name: "Secret garden",
    bg: "#dfe3cd",
    frame: "#fffcf0",
    ink: "#6e775c",
    line: "#9da387",
  },
};
const stickers = [
  ["♡", "Heart"],
  ["✧", "Star"],
  ["❀", "Flower"],
  ["୨୧", "Bow"],
  ["✿", "Bloom"],
  ["♥", "Love"],
  ["✦", "Sparkle"],
  ["❦", "Flourish"],
];
function loadImg(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const i = new Image();
    i.onload = () => resolve(i);
    i.onerror = reject;
    i.src = src;
  });
}
function cover(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  const r = Math.max(w / img.width, h / img.height),
    sw = w / r,
    sh = h / r;
  ctx.drawImage(
    img,
    (img.width - sw) / 2,
    (img.height - sh) / 2,
    sw,
    sh,
    x,
    y,
    w,
    h,
  );
}
const readFile = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = reject;
    r.readAsDataURL(file);
  });
export default function Photobooth({
  world,
  toast,
  onArchive,
}: {
  world: World;
  toast: (s: string) => void;
  onArchive: () => void;
}) {
  const [template, setTemplate] = useState<Template>("lace"),
    [count, setCount] = useState(3),
    [shots, setShots] = useState<string[]>([]),
    [layers, setLayers] = useState<Layer[]>([]),
    [selected, setSelected] = useState(""),
    [caption, setCaption] = useState("adiosciaociao"),
    [filter, setFilter] = useState("none"),
    [timer, setTimer] = useState(3),
    [countdown, setCountdown] = useState(0),
    [camera, setCamera] = useState(false),
    [facing, setFacing] = useState<"user" | "environment">("user"),
    [err, setErr] = useState(""),
    [busy, setBusy] = useState(false),
    [album, setAlbum] = useState(""),
    [tab, setTab] = useState<"capture" | "decorate">("capture");
  const canvas = useRef<HTMLCanvasElement>(null),
    video = useRef<HTMLVideoElement>(null),
    stream = useRef<MediaStream | null>(null),
    generation = useRef(0),
    imageCache = useRef(new Map<string, Promise<HTMLImageElement>>()),
    drag = useRef<{ id: string; dx: number; dy: number } | null>(null),
    timeoutRef = useRef<number | null>(null),
    cancelled = useRef(false);
  const h = count === 3 ? 1320 : 1710;
  const selectedLayer = layers.find((l) => l.id === selected);
  const albums = world.items.filter((i) => i.kind === "album");
  const stopCamera = () => {
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    setCamera(false);
    setCountdown(0);
    if (timeoutRef.current) window.clearTimeout(timeoutRef.current);
  };
  useEffect(
    () => () => {
      cancelled.current = true;
      stream.current?.getTracks().forEach((t) => t.stop());
      if (timeoutRef.current) window.clearTimeout(timeoutRef.current);
    },
    [],
  );
  useEffect(() => {
    if (tab === "decorate" && camera) {
      stream.current?.getTracks().forEach((t) => t.stop());
      stream.current = null;
      setCamera(false);
      setCountdown(0);
      if (timeoutRef.current) window.clearTimeout(timeoutRef.current);
    }
  }, [tab, camera]);
  const startCamera = async () => {
    setErr("");
    if (!navigator.mediaDevices?.getUserMedia) {
      setErr(
        "Camera requires HTTPS or localhost. You can upload photos instead.",
      );
      return;
    }
    try {
      stream.current?.getTracks().forEach((t) => t.stop());
      const s = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: facing }, width: { ideal: 1280 } },
        audio: false,
      });
      stream.current = s;
      setCamera(true);
      setTimeout(() => {
        if (video.current) {
          video.current.srcObject = s;
          void video.current.play().catch(() => {});
        }
      }, 0);
    } catch {
      setErr(
        "Camera permission is unavailable. Allow camera access in your browser, or import photos.",
      );
    }
  };
  const capture = () => {
    if (!video.current || shots.length >= count) return;
    const snap = () => {
      const v = video.current;
      if (!v || !v.videoWidth) {
        setErr("The camera is not ready.");
        setCountdown(0);
        return;
      }
      const c = document.createElement("canvas");
      c.width = v.videoWidth;
      c.height = v.videoHeight;
      const ctx = c.getContext("2d")!;
      if (facing === "user") {
        ctx.translate(c.width, 0);
        ctx.scale(-1, 1);
      }
      ctx.drawImage(v, 0, 0);
      setShots((p) =>
        p.length < count ? [...p, c.toDataURL("image/jpeg", 0.91)] : p,
      );
      setCountdown(0);
    };
    let remaining = timer;
    setCountdown(remaining);
    const tick = () => {
      remaining--;
      if (remaining <= 0) snap();
      else {
        setCountdown(remaining);
        timeoutRef.current = window.setTimeout(tick, 1000);
      }
    };
    timeoutRef.current = window.setTimeout(tick, 1000);
  };
  const importShots = async (files: FileList | null) => {
    if (!files) return;
    setErr("");
    try {
      const values = await Promise.all(
        Array.from(files)
          .slice(0, count - shots.length)
          .map(async (f) => {
            if (!f.type.startsWith("image/") || f.size > 20 * 1024 * 1024)
              throw Error("Choose images under 20 MB.");
            const url = await readFile(f);
            await loadImg(url);
            return url;
          }),
      );
      setShots((p) => [...p, ...values].slice(0, count));
    } catch {
      setErr("One image could not be opened. Try JPEG, PNG or WebP.");
    }
  };
  const addLayer = (type: Layer["type"], value: string) => {
    const id = uuid();
    setLayers((p) => [
      ...p,
      {
        id,
        type,
        value,
        x: 300,
        y: h * 0.5,
        scale: 1,
        rotation: 0,
        color: presets[template].ink,
      },
    ]);
    setSelected(id);
    setTab("decorate");
  };
  const updateLayer = (patch: Partial<Layer>) =>
    setLayers((prev) =>
      prev.map((l) => (l.id === selected ? { ...l, ...patch } : l)),
    );
  const draw = useCallback(async () => {
    const c = canvas.current;
    if (!c) return;
    const seq = ++generation.current;
    const cachedImage = (src: string) => {
      let pending = imageCache.current.get(src);
      if (!pending) {
        pending = loadImg(src);
        imageCache.current.set(src, pending);
      }
      return pending;
    };
    const shotImgs = await Promise.all(
      shots.slice(0, count).map((s) => cachedImage(s).catch(() => null)),
    );
    const layerImgs = await Promise.all(
      layers.map((l) =>
        l.type === "image"
          ? cachedImage(l.value).catch(() => null)
          : Promise.resolve(null),
      ),
    );
    if (seq !== generation.current) return;
    const ctx = c.getContext("2d")!;
    const p = presets[template],
      W = 600,
      H = h;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = p.bg;
    ctx.fillRect(0, 0, W, H);
    if (template === "dots") {
      ctx.fillStyle = "#704759";
      for (let y = 16; y < H; y += 28)
        for (let x = 16; x < W; x += 28) {
          ctx.beginPath();
          ctx.arc(x, y, 2.5, 0, Math.PI * 2);
          ctx.fill();
        }
    }
    if (template === "lace" || template === "garden") {
      ctx.strokeStyle = p.line;
      ctx.lineWidth = 1;
      for (let y = 10; y < H; y += 23) {
        for (const x of [14, W - 14]) {
          ctx.beginPath();
          ctx.arc(x, y, 9, 0, Math.PI * 2);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(x, y, 4, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
    }
    const x = 46,
      w = 508,
      frameH = 365;
    for (let j = 0; j < count; j++) {
      const y = 36 + j * 393;
      ctx.fillStyle = p.frame;
      ctx.fillRect(x - 7, y - 7, w + 14, frameH + 14);
      ctx.strokeStyle = p.line;
      ctx.lineWidth = 2;
      ctx.strokeRect(x - 7, y - 7, w + 14, frameH + 14);
      const img = shotImgs[j];
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, y, w, frameH);
      ctx.clip();
      if (img) {
        ctx.filter =
          filter === "mono"
            ? "grayscale(1)"
            : filter === "vintage"
              ? "sepia(.45) contrast(.93) saturate(.8)"
              : filter === "soft"
                ? "contrast(.9) saturate(.8) brightness(1.09)"
                : "none";
        cover(ctx, img, x, y, w, frameH);
      } else {
        ctx.fillStyle = template === "midnight" ? "#b9a6ae" : "#d3bcb9";
        ctx.fillRect(x, y, w, frameH);
        ctx.fillStyle = template === "midnight" ? "#342c36" : "#8a6b71";
        ctx.font = "italic 32px Georgia";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("photo " + (j + 1), W / 2, y + frameH / 2);
      }
      ctx.restore();
    }
    ctx.fillStyle = p.ink;
    ctx.font = "italic 36px Georgia";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(caption.slice(0, 35), W / 2, H - 65, 510);
    ctx.font = "20px Georgia";
    ctx.fillText("♡", W / 2, H - 27);
    layers.forEach((l, i) => {
      ctx.save();
      ctx.translate(l.x, l.y);
      ctx.rotate((l.rotation * Math.PI) / 180);
      ctx.scale(l.scale, l.scale);
      ctx.fillStyle = l.color;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      if (l.type === "image" && layerImgs[i]) {
        const img = layerImgs[i]!,
          s = Math.min(120 / img.width, 120 / img.height);
        ctx.drawImage(
          img,
          (-img.width * s) / 2,
          (-img.height * s) / 2,
          img.width * s,
          img.height * s,
        );
      } else if (l.type !== "image") {
        ctx.font =
          l.type === "symbol" ? "bold 88px Georgia" : "italic 38px Georgia";
        ctx.fillText(l.value, 0, 0, 420);
      }
      ctx.restore();
    });
  }, [shots, count, layers, template, caption, filter, h]);
  useEffect(() => {
    void draw();
  }, [draw]);
  const blob = async () => {
    await draw();
    const c = canvas.current;
    if (!c) throw Error("The studio is not ready.");
    return canvasBlob(c, "image/png");
  };
  const save = async () => {
    if (!shots.length) {
      toast("Take or upload at least one photo first.");
      return;
    }
    setBusy(true);
    try {
      let albumId =
        album || albums.find((a) => a.data.title === "Photo strips")?.id;
      if (!albumId) {
        albumId = (
          await world.save("album", {
            title: "Photo strips",
            date: today(),
            color: "ivory",
            caption: "Photobooth creations.",
          })
        ).id;
      }
      await world.upload(await blob(), {
        title: caption || "Photo strip",
        albumId,
        date: today(),
        caption: "Created in The Photobooth",
        source: "photobooth",
      });
      toast("Photo strip saved to your archive.");
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const coords = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const r = event.currentTarget.getBoundingClientRect();
    return {
      x: ((event.clientX - r.left) * 600) / r.width,
      y: ((event.clientY - r.top) * h) / r.height,
    };
  };
  return (
    <>
      <SectionTitle
        title="The photobooth"
        subtitle="Take a little piece of today with you."
        action={
          <Button variant="secondary" onClick={onArchive}>
            <FolderHeart size={17} /> Archive
          </Button>
        }
      />
      <div className="studio-grid">
        <div className="studio-preview paper-panel">
          <div className="studio-meta">
            <span>YOUR PHOTO STRIP</span>
            <span>
              {shots.length} / {count}
            </span>
          </div>
          <div className="canvas-wrap">
            <canvas
              aria-label="Photo strip preview, draggable stickers"
              ref={canvas}
              width={600}
              height={h}
              onPointerDown={(e) => {
                const p = coords(e);
                const l = [...layers]
                  .reverse()
                  .find(
                    (v) =>
                      Math.abs(v.x - p.x) < Math.max(55, 90 * v.scale) &&
                      Math.abs(v.y - p.y) < Math.max(40, 65 * v.scale),
                  );
                if (l) {
                  setSelected(l.id);
                  drag.current = { id: l.id, dx: p.x - l.x, dy: p.y - l.y };
                  e.currentTarget.setPointerCapture(e.pointerId);
                }
              }}
              onPointerMove={(e) => {
                if (!drag.current) return;
                const p = coords(e),
                  d = drag.current;
                setLayers((prev) =>
                  prev.map((l) =>
                    l.id === d.id
                      ? {
                          ...l,
                          x: within(p.x - d.dx, 12, 588),
                          y: within(p.y - d.dy, 12, h - 12),
                        }
                      : l,
                  ),
                );
              }}
              onPointerUp={() => (drag.current = null)}
              onPointerCancel={() => (drag.current = null)}
            />
          </div>
          <div className="studio-export">
            <Button
              disabled={!shots.length}
              variant="secondary"
              onClick={async () => {
                try {
                  downloadBlob(await blob(), "adiosciaociao-photobooth.png");
                  toast("Photo strip downloaded");
                } catch (e) {
                  setErr((e as Error).message);
                }
              }}
            >
              <Download size={16} /> PNG
            </Button>
            <Button
              disabled={!shots.length || busy}
              onClick={() => void save()}
            >
              <Save size={16} /> {busy ? "Saving…" : "Save to archive"}
            </Button>
          </div>
        </div>
        <div className="studio-tools">
          <div className="segmented">
            <button
              className={tab === "capture" ? "active" : ""}
              onClick={() => setTab("capture")}
            >
              <Camera size={15} /> Capture
            </button>
            <button
              className={tab === "decorate" ? "active" : ""}
              onClick={() => setTab("decorate")}
            >
              <Sticker size={15} /> Decorate
            </button>
          </div>
          <div className="paper-panel studio-controls">
            <h3>Choose your frame</h3>
            <div className="template-options">
              {Object.entries(presets).map(([key, p]) => (
                <button
                  key={key}
                  title={p.name}
                  aria-pressed={template === key}
                  className={
                    "template-option " + (template === key ? "selected" : "")
                  }
                  onClick={() => setTemplate(key as Template)}
                >
                  <div style={{ background: p.bg, borderColor: p.line }}>
                    <i style={{ background: p.frame }} />
                    <i style={{ background: p.frame }} />
                    <i style={{ background: p.frame }} />
                  </div>
                  <span>{p.name}</span>
                </button>
              ))}
            </div>
            <div className="form-grid two">
              <Field label="Frames">
                <select
                  value={count}
                  onChange={(e) => {
                    const n = +e.target.value;
                    setCount(n);
                    setShots((p) => p.slice(0, n));
                    setLayers((p) =>
                      p.map((l) => ({
                        ...l,
                        y: Math.min(l.y, n === 3 ? 1290 : 1680),
                      })),
                    );
                  }}
                >
                  <option value="3">3 photos</option>
                  <option value="4">4 photos</option>
                </select>
              </Field>
              <Field label="Filter">
                <select
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                >
                  <option value="none">Original</option>
                  <option value="mono">Black & white</option>
                  <option value="vintage">Vintage</option>
                  <option value="soft">Soft film</option>
                </select>
              </Field>
            </div>
            {tab === "capture" ? (
              <>
                <h3>Capture moments</h3>
                <div className="camera-box">
                  {camera ? (
                    <>
                      <video
                        ref={video}
                        autoPlay
                        playsInline
                        muted
                        style={{
                          transform: facing === "user" ? "scaleX(-1)" : "",
                        }}
                      />
                      {countdown > 0 && (
                        <div className="countdown">{countdown}</div>
                      )}
                    </>
                  ) : (
                    <div>
                      <Camera size={34} />
                      <p>Camera is off</p>
                    </div>
                  )}
                </div>
                <div className="action-row">
                  <Button
                    variant="secondary"
                    onClick={() => (camera ? stopCamera() : void startCamera())}
                  >
                    <Camera size={16} />
                    {camera ? "Stop camera" : "Start camera"}
                  </Button>
                  <Button
                    variant="ghost"
                    onClick={() => {
                      stopCamera();
                      setFacing((p) => (p === "user" ? "environment" : "user"));
                    }}
                  >
                    <FlipHorizontal size={15} />{" "}
                    {facing === "user" ? "Front" : "Back"}
                  </Button>
                </div>
                <div className="form-grid two">
                  <Field label="Countdown">
                    <select
                      value={timer}
                      onChange={(e) => setTimer(+e.target.value)}
                    >
                      <option value="3">3 seconds</option>
                      <option value="5">5 seconds</option>
                      <option value="10">10 seconds</option>
                    </select>
                  </Field>
                  <Button
                    disabled={!camera || !!countdown || shots.length >= count}
                    onClick={capture}
                  >
                    <Camera size={17} /> Take photo
                  </Button>
                </div>
                <label className="upload-label">
                  <ImagePlus size={18} /> Import photos
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    disabled={shots.length >= count}
                    onChange={(e) => {
                      void importShots(e.target.files);
                      e.target.value = "";
                    }}
                  />
                </label>
                <div className="shot-list">
                  {shots.map((s, i) => (
                    <div key={i}>
                      <img src={s} alt={"Capture " + (i + 1)} />
                      <IconButton
                        label={"Remove photo " + (i + 1)}
                        onClick={() =>
                          setShots((p) => p.filter((_, n) => n !== i))
                        }
                      >
                        <Trash2 size={13} />
                      </IconButton>
                    </div>
                  ))}
                  {!shots.length && <small>No photos yet.</small>}
                </div>
                <Button
                  variant="ghost"
                  disabled={!shots.length}
                  onClick={() => setShots([])}
                >
                  <RotateCcw size={16} /> Retake all
                </Button>
              </>
            ) : (
              <>
                <h3>Decorations</h3>
                <div className="sticker-picker">
                  {stickers.map(([s, label]) => (
                    <button
                      key={s}
                      title={label}
                      aria-label={"Add " + label}
                      onClick={() => addLayer("symbol", s)}
                    >
                      {s}
                    </button>
                  ))}
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const data = new FormData(e.currentTarget);
                    const value = String(data.get("text") || "").trim();
                    if (value) addLayer("text", value.slice(0, 35));
                    e.currentTarget.reset();
                  }}
                  className="inline-form"
                >
                  <input
                    name="text"
                    placeholder="Add handwritten text"
                    maxLength={35}
                  />
                  <Button type="submit" variant="secondary">
                    <Plus size={16} /> Add
                  </Button>
                </form>
                <label className="upload-label">
                  <Upload size={16} /> Import a sticker
                  <input
                    type="file"
                    accept="image/png,image/webp,image/jpeg"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (f && f.size < 5 * 1024 * 1024) {
                        try {
                          addLayer("image", await readFile(f));
                        } catch {
                          setErr("Cannot read sticker");
                        }
                      } else if (f) setErr("Choose a sticker under 5 MB.");
                      e.target.value = "";
                    }}
                  />
                </label>
                {layers.length > 0 && (
                  <>
                    <Field label="Selected layer">
                      <select
                        value={selected}
                        onChange={(e) => setSelected(e.target.value)}
                      >
                        {layers.map((l, i) => (
                          <option key={l.id} value={l.id}>
                            {i + 1}.{" "}
                            {l.type === "image" ? "Custom sticker" : l.value}
                          </option>
                        ))}
                      </select>
                    </Field>
                    {selectedLayer && (
                      <>
                        <div className="form-grid two">
                          <Field label="Size">
                            <input
                              type="range"
                              min=".4"
                              max="2"
                              step=".1"
                              value={selectedLayer.scale}
                              onChange={(e) =>
                                updateLayer({ scale: +e.target.value })
                              }
                            />
                          </Field>
                          <Field label="Rotate">
                            <input
                              type="range"
                              min="-180"
                              max="180"
                              value={selectedLayer.rotation}
                              onChange={(e) =>
                                updateLayer({ rotation: +e.target.value })
                              }
                            />
                          </Field>
                          <Field label="Horizontal position">
                            <input
                              type="range"
                              min="12"
                              max="588"
                              value={selectedLayer.x}
                              onChange={(e) =>
                                updateLayer({ x: +e.target.value })
                              }
                            />
                          </Field>
                          <Field label="Vertical position">
                            <input
                              type="range"
                              min="12"
                              max={h - 12}
                              value={selectedLayer.y}
                              onChange={(e) =>
                                updateLayer({ y: +e.target.value })
                              }
                            />
                          </Field>
                        </div>
                        <Button
                          variant="ghost"
                          onClick={() => {
                            setLayers((p) =>
                              p.filter((l) => l.id !== selected),
                            );
                            setSelected(
                              layers.find((l) => l.id !== selected)?.id ?? "",
                            );
                          }}
                        >
                          <Trash2 size={15} /> Remove layer
                        </Button>
                      </>
                    )}
                    <Button
                      variant="ghost"
                      onClick={() => {
                        setLayers((p) => p.slice(0, -1));
                        setSelected(layers.at(-2)?.id ?? "");
                      }}
                    >
                      <RotateCcw size={15} /> Undo last decoration
                    </Button>
                  </>
                )}
                <p className="muted small">
                  Drag decorations on the strip, or use the position controls.
                </p>
              </>
            )}
            <Field label="Strip caption">
              <input
                value={caption}
                maxLength={35}
                onChange={(e) => setCaption(e.target.value)}
              />
            </Field>
            <Field label="Save into album">
              <select value={album} onChange={(e) => setAlbum(e.target.value)}>
                <option value="">Photo strips (default)</option>
                {albums.map((a) => (
                  <option value={a.id} key={a.id}>
                    {a.data.title}
                  </option>
                ))}
              </select>
            </Field>
            <FormError message={err} />
          </div>
        </div>
      </div>
    </>
  );
}
