"use client";
import { stickers, finishes, favourites, boardImage, makeDecoration } from "@/lib/decorations";
import { MissYou, nickname } from "./miss-you";
import { useEffect, useState, useMemo, useRef, ReactNode } from "react";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Cloud,
  Download,
  Ellipsis,
  FolderPlus,
  FolderOpen,
  Gift,
  Heart,
  ImagePlus,
  Images,
  Mail,
  Music,
  NotebookPen,
  Pin,
  Plus,
  Search,
  Send,
  Sparkles,
  Trash2,
  Upload,
  X,
  Lock,
  Clock,
  CheckCircle2,
  ExternalLink,
  Settings,
  Shuffle,
  RefreshCw,
  LogOut,
  Move,
  Grip,
  Star,
  PenLine,
} from "lucide-react";
import type { World } from "@/lib/use-world";
import {
  Item,
  Kind,
  Page,
  dateKey,
  dateLabel,
  datePlus,
  shortDate,
  today,
  safeLink,
  within,
} from "@/lib/model";
import {
  Button,
  IconButton,
  SectionTitle,
  Dialog,
  Empty,
  Field,
  FolderArt,
  Envelope,
  NotebookArt,
  Photo,
  ShareActions,
  Portrait,
  photoDownload,
  FormError,
} from "./ui";
import { compressImage, downloadBlob, request } from "@/lib/backend";
export type ScreenProps = {
  world: World;
  toast: (s: string) => void;
  navigate: (page: Page, id?: string) => void;
  target?: string;
  clearTarget: () => void;
};
const message = (e: unknown) =>
  e instanceof Error ? e.message : "Something went wrong.";
const confirmRemove = (name: string) =>
  window.confirm("Remove " + name + " from your space?");
const kinds = (world: World, k: Kind) =>
  world.items.filter((x) => x.kind === k);
const titleOf = (i: Item) => String(i.data.title || "Untitled");
const linkTo = (page: Page, id: string) =>
  typeof window === "undefined"
    ? ""
    : window.location.origin +
      window.location.pathname +
      "#" +
      page +
      "/" +
      encodeURIComponent(id);
function AsyncForm({
  children,
  onSubmit,
  submit = "Save",
  secondary,
  onCancel,
}: {
  children: ReactNode;
  onSubmit: (data: FormData) => Promise<void>;
  submit?: string;
  secondary?: ReactNode;
  onCancel?: () => void;
}) {
  const [busy, setBusy] = useState(false),
    [err, setErr] = useState("");
  return (
    <form
      className="editor-form"
      onSubmit={async (e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        setBusy(true);
        setErr("");
        try {
          await onSubmit(data);
        } catch (err) {
          setErr(message(err));
        } finally {
          setBusy(false);
        }
      }}
    >
      {children}
      <FormError message={err} />
      <div className="dialog-actions">
        {secondary}
        {onCancel && (
          <Button variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
        )}
        <Button type="submit" disabled={busy}>
          {busy ? "Saving…" : submit}
        </Button>
      </div>
    </form>
  );
}
const val = (data: FormData, key: string) => String(data.get(key) ?? "").trim();
// Only the illustrated mastheads are shown. The grid uses the selected year.
const monthArt = [
  "01-january", "02-february", "03-march", "04-april",
  "05-may", "06-june", "07-july-01", "08-august",
  "09-september", "10-october", "11-november", "12-december",
];
const weekday = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
function monthCells(year: number, month: number) {
  const first = new Date(year, month, 1),
    offset = (first.getDay() + 6) % 7,
    days = new Date(year, month + 1, 0).getDate();
  return Array.from({ length: Math.ceil((offset + days) / 7) * 7 }, (_, i) => {
    const n = i - offset + 1;
    return n < 1 || n > days
      ? null
      : {
          day: n,
          key: [
            year,
            String(month + 1).padStart(2, "0"),
            String(n).padStart(2, "0"),
          ].join("-"),
        };
  });
}
function CalendarGrid({
  year,
  month,
  selected,
  onSelect,
  events,
  mini = false,
}: {
  year: number;
  month: number;
  selected: string;
  onSelect: (day: string) => void;
  events: Item[];
  mini?: boolean;
}) {
  return (
    <div className={"calendar-grid " + (mini ? "mini" : "")}>
      {weekday.map((d) => (
        <div className="weekday" key={d}>
          {mini ? d.slice(0, 2) : d}
        </div>
      ))}
      {monthCells(year, month).map((c, i) =>
        c ? (
          <button
            key={c.key}
            aria-label={dateLabel(c.key)}
            className={
              "day " +
              (c.key === today() ? "today " : "") +
              (c.key === selected ? "selected" : "")
            }
            onClick={() => onSelect(c.key)}
          >
            <span>{c.day}</span>
            {events.some((e) => e.data.date === c.key) && (
              <i aria-label="Has event" />
            )}
            {!mini &&
              events
                .filter((e) => e.data.date === c.key)
                .slice(0, 2)
                .map((e) => <small key={e.id}>{titleOf(e)}</small>)}
          </button>
        ) : (
          <div key={i} className="day blank" />
        ),
      )}
    </div>
  );
}
export function Home({ world, navigate, toast }: ScreenProps) {
  const greeting = nickname(world.me?.name).toLowerCase();
  const events = kinds(world, "event"),
    letters = kinds(world, "letter").filter(
      (i) => i.recipient_id === world.me?.id && i.data.status === "sent",
    ),
    albums = kinds(world, "album"),
    photos = kinds(world, "photo"),
    wishes = kinds(world, "wish");
  const settings = kinds(world, "setting").find(
      (s) => s.data.type === "relationship",
    ),
    since = settings?.data.anniversary;
  const days = since
    ? Math.max(
        0,
        Math.floor(
          (Date.parse(today() + "T00:00:00+08:00") -
            Date.parse(since + "T00:00:00+08:00")) /
            86400000,
        ),
      )
    : null;
  const upcoming = events
    .filter((e) => e.data.date >= today() && e.data.status !== "completed")
    .sort((a, b) => a.data.date.localeCompare(b.data.date))[0];
  const day = today(),
    month = Number(day.slice(5, 7)) - 1,
    year = Number(day.slice(0, 4));
  const recent = photos.slice(0, 2);
  return (
    <div className="home">
      <div className="home-heading">
        <div>
          <p className="date-line">
            {new Date().toLocaleDateString("en-MY", {
              weekday: "long",
              year: "numeric",
              day: "numeric",
              month: "long",
              timeZone: "Asia/Kuala_Lumpur",
            })}
          </p>
          <h1>
            hello, <em>{greeting}.</em>
          </h1>
        </div>
        <button
          className="little-heart"
          onClick={() => navigate("settings")}
          title="Personalise your space"
        >
          <Heart size={18} />
          <span>
            {world.me?.name} & {world.partner?.name ?? "your person"}
          </span>
        </button>
      </div>
      <div className="home-top">
        <div className="hero-paper">
          <div className="hero-photo" aria-hidden />
          <div className="hero-content">
            <span className="tiny-script">our little world</span>
            <h2>
              Every day,
              <br />a little closer.
            </h2>
            <div className="hero-rule" />
            {days === null ? (
              <div>
                <p>When did our story begin?</p>
                <button
                  className="text-link"
                  onClick={() => navigate("settings")}
                >
                  Set our anniversary <ArrowUpRight size={14} />
                </button>
              </div>
            ) : (
              <div className="day-count">
                <strong>{days.toLocaleString()}</strong>
                <span> days together</span>
              </div>
            )}
            <div className="hero-bottom">
              <Heart size={14} fill="currentColor" /> <span>adiosciaociao</span>
            </div>
          </div>
        </div>
        <div className="date-card paper-panel">
          <div className="date-card-top">
            <span className="eyebrow">RENDEZVOUS</span>
            <IconButton
              label="Open calendar"
              onClick={() => navigate("calendar")}
            >
              <ArrowUpRight size={18} />
            </IconButton>
          </div>
          <h2>
            {new Date(year, month, 1).toLocaleDateString("en-MY", {
              month: "long",
            })}{" "}
            <em>{year}</em>
          </h2>
          <CalendarGrid
            year={year}
            month={month}
            selected={today()}
            events={events}
            mini
            onSelect={(day) => navigate("calendar", "day:" + day)}
          />
          <div className="next-date">
            <span className="mini-icon">
              <CalendarDays size={18} />
            </span>
            <div>
              <small>{upcoming ? "NEXT DATE" : "YOUR NEXT DATE"}</small>
              <strong>
                {upcoming ? titleOf(upcoming) : "Make a little plan"}
              </strong>
              {upcoming && (
                <span>
                  {shortDate(upcoming.data.date)}
                  {upcoming.data.time ? " · " + upcoming.data.time : ""}
                </span>
              )}
            </div>
            <IconButton
              label="Plan a date"
              onClick={() => navigate("calendar", upcoming?.id)}
            >
              <ChevronRight size={17} />
            </IconButton>
          </div>
        </div>
      </div>
      <MissYou key={world.me?.id} world={world} />
      <div className="home-middle">
        <div className="home-collection">
          <div className="mini-heading">
            <h2>Our little things</h2>
            <button className="text-link" onClick={() => navigate("archive")}>
              All memories <ChevronRight size={15} />
            </button>
          </div>
          <div className="home-folders">
            <button onClick={() => navigate("archive")} className="home-folder">
              <FolderArt color="rose" />
              <strong>Our archive</strong>
              <small>{albums.length} albums</small>
            </button>
            <button
              onClick={() => navigate("photobooth")}
              className="home-folder"
            >
              <div className="strip-art" aria-hidden />
              <strong>Photobooth</strong>
              <small>Make a photo strip</small>
            </button>
            <button
              onClick={() => navigate("notebooks")}
              className="home-folder"
            >
              <NotebookArt color="olive" title="Our story" />
              <strong>Notebooks</strong>
              <small>Write it down</small>
            </button>
            <button
              onClick={() => navigate("wishlist")}
              className="home-folder"
            >
              <FolderArt color="ivory" />
              <strong>Little wishes</strong>
              <small>
                {wishes.filter((w) => !w.data.done).length}{" "}
                {wishes.filter((w) => !w.data.done).length === 1
                  ? "wish"
                  : "wishes"}
              </small>
            </button>
          </div>
        </div>
        <div className="letter-home paper-panel">
          <div className="mini-heading">
            <span className="eyebrow">LOVE LETTERS</span>
            <IconButton
              label="Open letters"
              onClick={() => navigate("letters")}
            >
              <ArrowUpRight size={17} />
            </IconButton>
          </div>
          <div className="lace-envelope" aria-hidden />
          <div>
            <h3>
              {letters.filter((l) => !l.data.read).length
                ? letters.filter((l) => !l.data.read).length +
                  " little letter" +
                  (letters.filter((l) => !l.data.read).length === 1 ? "" : "s")
                : "Sealed with love"}
            </h3>
            <button className="text-link" onClick={() => navigate("letters")}>
              {letters.length ? "Open the mailbox" : "Write a letter"}{" "}
              <ChevronRight size={14} />
            </button>
          </div>
        </div>
      </div>
      <div className="home-bottom">
        <div className="recent-section">
          <div className="mini-heading">
            <h2>Recent memories</h2>
            <button className="text-link" onClick={() => navigate("archive")}>
              View all <ChevronRight size={15} />
            </button>
          </div>
          {recent.length ? (
            <div className="recent-images">
              {recent.map((p) => (
                <button
                  key={p.id}
                  className="polaroid"
                  onClick={() => navigate("archive", p.id)}
                >
                  <Photo item={p} cloud={world.cloud} />
                  <span>{titleOf(p)}</span>
                </button>
              ))}
            </div>
          ) : (
            <button
              className="empty-memory"
              onClick={() => navigate("archive")}
            >
              <ImagePlus size={24} />
              <div>
                <strong>Make space for a memory</strong>
                <small>Add our first picture to the archive.</small>
              </div>
              <ArrowRight size={18} />
            </button>
          )}
        </div>
        <button className="fridge-home" onClick={() => navigate("fridge")}>
          <span className="lace-pin" aria-hidden />
          <div>
            <h3>On our fridge</h3>
            <p>Little notes, photos & keepsakes.</p>
          </div>
          <ArrowUpRight size={18} />
        </button>
      </div>
    </div>
  );
}
function DriveBatch({ photos, albumName, transfer, busy }: {
  photos: Item[];
  albumName?: string;
  transfer: World["transfer"];
  busy: boolean;
}) {
  const [queue, setQueue] = useState<Item[] | null>(null);
  const [completed, setCompleted] = useState(0);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState("");
  const stop = useRef(false);
  useEffect(() => () => { stop.current = true; }, []);
  const pending = photos.filter((p) => !p.data.driveId);
  const scope = albumName ? "album" : "archive";
  async function start() {
    if (!queue || running) return;
    stop.current = false;
    setRunning(true);
    setError("");
    setCompleted(0);
    const remaining: Item[] = [];
    for (const [index, photo] of queue.entries()) {
      if (stop.current) {
        remaining.push(...queue.slice(index));
        break;
      }
      try {
        await transfer(photo);
      } catch (e) {
        remaining.push(photo);
        setError(message(e));
      }
      setCompleted(index + 1);
    }
    setQueue(remaining);
    setRunning(false);
  }
  function close() {
    if (running) stop.current = true;
    else setQueue(null);
  }
  if (!photos.length && !queue) return null;
  return (
    <>
      <Button variant="secondary" disabled={busy || running || !pending.length}
        onClick={() => { setQueue(pending); setCompleted(0); setError(""); }}>
        <Cloud size={17} />
        {pending.length ? "Transfer " + scope + " to Drive" : "All files in Drive"}
      </Button>
      {queue && (
        <Dialog title={albumName || "Entire archive"} onClose={close}>
          {running ? (
            <>
              <p role="status">Transferring file {Math.min(completed + 1, queue.length)} of {queue.length}. Keep this tab open.</p>
              <progress value={completed} max={queue.length} />
              <Button variant="secondary" onClick={close}>Stop after this file</Button>
            </>
          ) : queue.length ? (
            <>
              <p>{queue.length} {queue.length === 1 ? "file" : "files"} remaining in this {scope}. Files already in Drive are skipped.</p>
              <p className="muted small">Includes files hidden by search. Each file stays visible in your archive after its storage moves from Supabase to Google Drive.</p>
              <FormError message={error} />
              <div className="action-row">
                <Button onClick={start}>{error ? "Retry remaining" : "Transfer to Drive"}</Button>
                <Button variant="secondary" onClick={close}>Cancel</Button>
              </div>
            </>
          ) : (
            <>
              <p role="status">Transfer complete. Your files are in Google Drive.</p>
              <Button onClick={close}>Done</Button>
            </>
          )}
        </Dialog>
      )}
    </>
  );
}

export function Archive({
  world,
  toast,
  navigate,
  target,
  clearTarget,
}: ScreenProps) {
  const albums = kinds(world, "album"),
    photos = kinds(world, "photo");
  const [albumId, setAlbumId] = useState("all"),
    [search, setSearch] = useState(""),
    [form, setForm] = useState<"new" | "edit" | null>(null),
    [edit, setEdit] = useState<Item | null>(null),
    [active, setActive] = useState<string | null>(null),
    [uploadOpen, setUploadOpen] = useState(false),
    [uploadBusy, setUploadBusy] = useState(false),
    [uploadErr, setUploadErr] = useState(""),
    [progress, setProgress] = useState(""),
    [files, setFiles] = useState<File[]>([]),
    [transfering, setTransfering] = useState(false),
    [editPhoto, setEditPhoto] = useState(false);
  const current = photos.find((p) => p.id === active),
    album = albums.find((a) => a.id === albumId);
  useEffect(() => {
    if (target) {
      const p = photos.find((p) => p.id === target),
        a = albums.find((p) => p.id === target);
      if (p) setActive(p.id);
      else if (a) setAlbumId(a.id);
    }
  }, [target, photos.length, albums.length]);
  const collection = photos.filter((p) => albumId === "all" || p.data.albumId === albumId);
  const filtered = collection.filter(
    (p) =>
      [p.data.title, p.data.caption]
        .join(" ")
        .toLowerCase()
        .includes(search.toLowerCase()),
  );
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const position = filtered.findIndex((p) => p.id === active);
  function browse(step: number) {
    const next = filtered[position + step];
    if (next && !transfering && !editPhoto) {
      clearTarget();
      setActive(next.id);
    }
  }
  const albumForm = async (data: FormData) => {
    const d = {
      title: val(data, "title"),
      date: val(data, "date"),
      location: val(data, "location"),
      caption: val(data, "caption"),
      color: val(data, "color"),
    };
    if (edit) await world.update(edit, d);
    else await world.save("album", d);
    setForm(null);
    toast(edit ? "Album updated" : "Album created");
  };
  const upload = async (data: FormData) => {
    if (!files.length) throw Error("Choose a photo or video.");
    setUploadBusy(true);
    let done = 0;
    try {
      const id = val(data, "album");
      for (const file of files) {
        setProgress("Uploading " + (done + 1) + " of " + files.length);
        await world.upload(file, {
          title: file.name.replace(/\.[^.]+$/, "").slice(0, 100),
          albumId: id,
          date: val(data, "date") || today(),
          caption: val(data, "caption"),
        });
        done++;
      }
      toast(done + " file" + (done === 1 ? "" : "s") + " saved");
      setUploadOpen(false);
      setFiles([]);
      setAlbumId(id || "all");
    } catch (e) {
      setUploadErr(
        message(e) + (done ? " (" + done + " saved before the error.)" : ""),
      );
      setFiles((prev) => prev.slice(done));
    } finally {
      setUploadBusy(false);
      setProgress("");
    }
  };
  const closePhoto = () => {
    setActive(null);
    setEditPhoto(false);
    clearTarget();
  };
  return (
    <>
      <SectionTitle
        title="Our archive"
        subtitle="A little collection of all the days we've lived."
        action={
          <>
            <Button
              variant="secondary"
              onClick={() => {
                setEdit(null);
                setForm("new");
              }}
            >
              <FolderPlus size={17} /> New album
            </Button>
            <Button
              onClick={() => {
                setUploadErr("");
                setUploadOpen(true);
              }}
            >
              <Upload size={17} /> Add photos & videos
            </Button>
          </>
        }
      />
      <div className="archive-toolbar">
        <button
          className="text-link"
          onClick={() => {
            setAlbumId("all");
            clearTarget();
          }}
        >
          <FolderOpen size={16} /> All albums
        </button>
        <div className="search-field">
          <Search size={16} />
          <input
            aria-label="Search memories"
            placeholder="Find a memory…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>
      {albumId === "all" ? (
        <div className="album-grid">
          {albums
            .filter((a) =>
              [a.data.title, a.data.caption, a.data.location]
                .join(" ")
                .toLowerCase()
                .includes(search.toLowerCase()),
            )
            .map((a) => (
              <div className="album-card" key={a.id}>
                <button className="album-open" onClick={() => setAlbumId(a.id)}>
                  <FolderArt color={a.data.color} />
                  <h3>{titleOf(a)}</h3>
                  <span>
                    {photos.filter((p) => p.data.albumId === a.id).length}{" "}
                    files · {shortDate(a.data.date)}
                  </span>
                </button>
                <IconButton
                  className="album-edit"
                  label={"Edit " + titleOf(a)}
                  onClick={() => {
                    setEdit(a);
                    setForm("edit");
                  }}
                >
                  <Ellipsis size={20} />
                </IconButton>
              </div>
            ))}
          <button
            className="album-new"
            onClick={() => {
              setEdit(null);
              setForm("new");
            }}
          >
            <Plus size={22} />
            <span>New album</span>
          </button>
        </div>
      ) : (
        <div className="album-detail paper-panel">
          <button
            className="text-link"
            onClick={() => {
              setAlbumId("all");
              clearTarget();
            }}
          >
            <ArrowLeft size={15} /> Albums
          </button>
          <div>
            <FolderArt color={album?.data.color} />
            <div>
              <h2>{album ? titleOf(album) : "Unsorted"}</h2>
              <p>{album?.data.caption || "Your photographed moments."}</p>
              <small>
                {album?.data.location}{" "}
                {album?.data.date && " · " + dateLabel(album.data.date)}
              </small>
            </div>
            {album && (
              <IconButton
                label="Edit album"
                onClick={() => {
                  setEdit(album);
                  setForm("edit");
                }}
              >
                <PenLine size={18} />
              </IconButton>
            )}
          </div>
        </div>
      )}
      {world.cloud && (
        <DriveBatch key={albumId} photos={collection} transfer={world.transfer}
          busy={transfering || uploadBusy}
          albumName={albumId === "all" ? undefined : album ? titleOf(album) || "Album" : "Unsorted"} />
      )}
      <div className="mini-heading archive-gallery-heading">
        <h2>{albumId === "all" ? "All memories" : "Memories"}</h2>
        <span className="muted small">{filtered.length} moments</span>
      </div>
      {filtered.length ? (
        <div className="photo-grid">
          {filtered.map((p) => (
            <button
              key={p.id}
              className="polaroid"
              onClick={() => {
                setActive(p.id);
                setEditPhoto(false);
              }}
            >
              <Photo item={p} cloud={world.cloud} />
              <div>
                <span>{titleOf(p)}</span>
                {p.data.driveId && (
                  <Cloud size={14} aria-label="Saved to Drive" />
                )}
              </div>
              <small>{shortDate(p.data.date)}</small>
            </button>
          ))}
        </div>
      ) : (
        <Empty
          icon={<Images size={30} />}
          title="A little space for memories"
          description="Upload photos or videos from your next date, or make a strip in the photobooth."
          action={
            <Button onClick={() => setUploadOpen(true)}>
              <ImagePlus size={17} /> Add photos & videos
            </Button>
          }
        />
      )}
      {form && (
        <Dialog
          title={edit ? "Edit album" : "New album"}
          onClose={() => setForm(null)}
        >
          <AsyncForm
            onSubmit={albumForm}
            onCancel={() => setForm(null)}
            secondary={
              edit && (
                <Button
                  variant="ghost"
                  onClick={async () => {
                    if (confirmRemove(titleOf(edit))) {
                      try {
                        for (const p of photos.filter(
                          (p) => p.data.albumId === edit.id,
                        ))
                          await world.update(p, { albumId: "" });
                        await world.remove(edit);
                        setForm(null);
                        setAlbumId("all");
                        toast(
                          "Album removed; photos are still in the archive.",
                        );
                      } catch (e) {
                        toast(message(e));
                      }
                    }
                  }}
                >
                  <Trash2 size={16} /> Delete
                </Button>
              )
            }
          >
            <Field label="Album name">
              <input
                required
                name="title"
                defaultValue={edit?.data.title}
                placeholder="A café date"
                maxLength={80}
              />
            </Field>
            <div className="form-grid two">
              <Field label="Date">
                <input
                  name="date"
                  type="date"
                  defaultValue={edit?.data.date ?? today()}
                />
              </Field>
              <Field label="Folder colour">
                <select name="color" defaultValue={edit?.data.color ?? "rose"}>
                  <option value="rose">Dusty rose</option>
                  <option value="ivory">Antique ivory</option>
                  <option value="olive">Vintage olive</option>
                  <option value="lavender">Lavender</option>
                  <option value="midnight">Midnight</option>
                </select>
              </Field>
            </div>
            <Field label="Place">
              <input
                name="location"
                defaultValue={edit?.data.location}
                placeholder="Where did we go?"
              />
            </Field>
            <Field label="Caption">
              <textarea
                name="caption"
                defaultValue={edit?.data.caption}
                rows={3}
              />
            </Field>
          </AsyncForm>
        </Dialog>
      )}
      {uploadOpen && (
        <Dialog
          title="Add photos & videos"
          onClose={() => {
            if (!uploadBusy) setUploadOpen(false);
          }}
        >
          <form
            className="editor-form"
            onSubmit={(e) => {
              e.preventDefault();
              void upload(new FormData(e.currentTarget)).catch((e) =>
                setUploadErr(message(e)),
              );
            }}
          >
            <label className="drop-area">
              <ImagePlus size={30} />
              <strong>
                {files.length
                  ? files.length +
                    " file" +
                    (files.length === 1 ? "" : "s") +
                    " selected"
                  : "Choose photos or videos"}
              </strong>
              <small>Photos and videos. MP4, MOV or WebM up to 50 MB per video.</small>
              <input
                type="file"
                accept="image/*,video/mp4,video/quicktime,video/webm,.mov,.mp4,.webm"
                multiple
                onChange={(e) => setFiles(Array.from(e.target.files ?? []))}
                disabled={uploadBusy}
              />
            </label>
            <Field label="Album">
              <select
                name="album"
                defaultValue={albumId === "all" ? "" : albumId}
              >
                <option value="">Unsorted memories</option>
                {albums.map((a) => (
                  <option key={a.id} value={a.id}>
                    {titleOf(a)}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Date">
              <input type="date" name="date" defaultValue={today()} />
            </Field>
            <Field label="Caption">
              <textarea rows={2} name="caption" placeholder="A little note…" />
            </Field>
            <p className="muted small">
              {world.cloud
                ? "Photos are compressed. Videos keep their original quality. Playback depends on your device."
                : "Preview files stay in this browser. Cloud sharing becomes available after configuration."}
            </p>
            <FormError message={uploadErr} />
            <Button type="submit" disabled={uploadBusy || !files.length}>
              {uploadBusy ? progress : "Save files"}
            </Button>
          </form>
        </Dialog>
      )}
      {current && (
        <Dialog title={titleOf(current)} wide onClose={closePhoto}>
          <div className="memory-stage"
            onTouchStart={(e) => {
              const t = e.touches[0];
              swipe.current = e.touches.length === 1 && !(e.target instanceof HTMLVideoElement)
                ? { x: t.clientX, y: t.clientY } : null;
            }}
            onTouchEnd={(e) => {
              if (!swipe.current || position < 0) return;
              const t = e.changedTouches[0];
              const dx = t.clientX - swipe.current.x;
              const dy = t.clientY - swipe.current.y;
              swipe.current = null;
              if (Math.abs(dx) > Math.max(55, Math.abs(dy) * 1.5)) browse(dx < 0 ? 1 : -1);
            }}>
            <Photo key={current.id} item={current} cloud={world.cloud} fit="contain" className="large-photo" />
          </div>
          {!editPhoto && position >= 0 && filtered.length > 1 && (
            <div className="memory-nav">
              <button aria-label="Previous memory" disabled={transfering || position === 0} onClick={() => browse(-1)}><ChevronLeft /></button>
              <small aria-live="polite">{position + 1} of {filtered.length}</small>
              <button aria-label="Next memory" disabled={transfering || position === filtered.length - 1} onClick={() => browse(1)}><ChevronRight /></button>
            </div>
          )}
          <div className="photo-details">
            <p>{current.data.caption || "No caption"}</p>
            <small>
              {dateLabel(current.data.date)} ·{" "}
              {current.data.driveId
                ? "In Google Drive"
                : world.cloud
                  ? "Private staging"
                  : "Local preview"}
            </small>
          </div>
          {editPhoto ? (
            <AsyncForm
              submit="Save changes"
              onSubmit={async (d) => {
                await world.update(current, {
                  title: val(d, "title"),
                  caption: val(d, "caption"),
                  albumId: val(d, "albumId"),
                  date: val(d, "date"),
                });
                setEditPhoto(false);
                toast("Photo updated");
              }}
              onCancel={() => setEditPhoto(false)}
            >
              <Field label="Title">
                <input name="title" required defaultValue={titleOf(current)} />
              </Field>
              <Field label="Date">
                <input
                  type="date"
                  name="date"
                  defaultValue={current.data.date}
                />
              </Field>
              <Field label="Caption">
                <textarea
                  name="caption"
                  rows={2}
                  defaultValue={current.data.caption}
                />
              </Field>
              <Field label="Album">
                <select
                  name="albumId"
                  defaultValue={current.data.albumId || ""}
                >
                  <option value="">Unsorted</option>
                  {albums.map((a) => (
                    <option value={a.id} key={a.id}>
                      {titleOf(a)}
                    </option>
                  ))}
                </select>
              </Field>
            </AsyncForm>
          ) : (
            <>
              <ShareActions
                title={titleOf(current)}
                shareUrl={linkTo("archive", current.id)}
                toast={toast}
                download={photoDownload(current, world.cloud)}
              />
              <div className="action-row">
                <Button
                  variant="secondary"
                  onClick={async () => {
                    try {
                      await world.save("fridge", {
                        title: titleOf(current),
                        type: "photo",
                        photoId: current.id,
                        x: 30,
                        y: 20,
                        scale: 1,
                        rotation: -3,
                        color: "ivory",
                      });
                      toast("Pinned to our fridge");
                    } catch (e) {
                      toast(message(e));
                    }
                  }}
                >
                  <Pin size={16} /> Pin to fridge
                </Button>
                <Button
                  variant="secondary"
                  disabled={transfering || Boolean(current.data.driveId)}
                  onClick={async () => {
                    setTransfering(true);
                    try {
                      await world.transfer(current);
                      toast("Saved to Google Drive");
                    } catch (e) {
                      toast(message(e));
                    } finally {
                      setTransfering(false);
                    }
                  }}
                >
                  <Cloud size={16} />{" "}
                  {current.data.driveId
                    ? "In Drive"
                    : transfering
                      ? "Transferring…"
                      : "Transfer to Drive"}
                </Button>
                <Button variant="ghost" onClick={() => setEditPhoto(true)}>
                  <PenLine size={16} /> Edit
                </Button>
                <Button
                  variant="ghost"
                  onClick={async () => {
                    if (confirmRemove(titleOf(current))) {
                      try {
                        await world.remove(current);
                        closePhoto();
                        toast(
                          "Removed from the archive. Any Drive copy is kept.",
                        );
                      } catch (e) {
                        toast(message(e));
                      }
                    }
                  }}
                >
                  <Trash2 size={16} /> Remove
                </Button>
              </div>
            </>
          )}
        </Dialog>
      )}
    </>
  );
}
export function Calendar({
  world,
  toast,
  navigate,
  target,
  clearTarget,
}: ScreenProps) {
  const events = kinds(world, "event"),
    start = today(),
    [month, setMonth] = useState(Number(start.slice(5, 7)) - 1),
    [year, setYear] = useState(Number(start.slice(0, 4))),
    [selected, setSelected] = useState(start),
    [editing, setEditing] = useState<Item | null>(null),
    [open, setOpen] = useState(false),
    [idea, setIdea] = useState("");
  useEffect(() => {
    if (target?.startsWith("day:")) {
      const day = target.slice(4);
      if (/^\d{4}-\d{2}-\d{2}$/.test(day)) {
        setSelected(day);
        setYear(+day.slice(0, 4));
        setMonth(+day.slice(5, 7) - 1);
      }
      return;
    }
    if (target) {
      const found = events.find((e) => e.id === target);
      if (found) {
        setSelected(found.data.date);
        setYear(+found.data.date.slice(0, 4));
        setMonth(+found.data.date.slice(5, 7) - 1);
        setEditing(found);
        setOpen(true);
      }
    }
  }, [target, events.length]);
  const previousDay = useRef(start);
  useEffect(() => {
    const past = previousDay.current;
    previousDay.current = start;
    if (past !== start && selected === past && !open) {
      setSelected(start);
      setMonth(Number(start.slice(5, 7)) - 1);
      setYear(Number(start.slice(0, 4)));
    }
  }, [start, selected, open]);
  const move = (n: number) => {
    setSelected(dateKey(new Date(Date.UTC(year, month + n, 1))));
    const d = new Date(year, month + n, 1);
    setYear(d.getFullYear());
    setMonth(d.getMonth());
  };
  const dayEvents = events
    .filter((e) => e.data.date === selected)
    .sort((a, b) => String(a.data.time).localeCompare(String(b.data.time)));
  const monthName = new Date(year, month, 1).toLocaleDateString("en-MY", { month: "long" });
  const save = async (data: FormData) => {
    const d = {
      title: val(data, "title"),
      date: val(data, "date"),
      time: val(data, "time"),
      place: val(data, "place"),
      budget: val(data, "budget"),
      notes: val(data, "notes"),
      status: val(data, "status"),
      albumId: val(data, "albumId"),
    };
    if (editing) await world.update(editing, d);
    else await world.save("event", d);
    setSelected(d.date);
    setYear(+d.date.slice(0, 4));
    setMonth(+d.date.slice(5, 7) - 1);
    setOpen(false);
    clearTarget();
    toast("Date saved");
  };
  const show = (e: Item | null) => {
    setEditing(e);
    setOpen(true);
  };
  return (
    <>
      <SectionTitle
        title="Rendezvous"
        subtitle="The next chapter starts with a little plan."
        action={
          <Button onClick={() => show(null)}>
            <Plus size={18} /> Plan a date
          </Button>
        }
      />
      <div className="calendar-layout">
        <div className="calendar-board paper-panel">
          <h2
            className="calendar-art"
            aria-label={monthName + " " + year}
            style={{
              backgroundImage: "url(/images/reference-images/calendar/2027-" + monthArt[month] + ".webp)",
            }}
          >
            <span>{year}</span>
          </h2>
          <div className="calendar-navigation">
            <IconButton label="Previous month" onClick={() => move(-1)}>
              <ChevronLeft size={18} />
            </IconButton>
            <button
              className="text-link"
              onClick={() => {
                setSelected(start);
                setYear(+start.slice(0, 4));
                setMonth(+start.slice(5, 7) - 1);
              }}
            >
              Today
            </button>
            <IconButton label="Next month" onClick={() => move(1)}>
              <ChevronRight size={18} />
            </IconButton>
          </div>
          <CalendarGrid
            year={year}
            month={month}
            selected={selected}
            onSelect={setSelected}
            events={events}
          />
        </div>
        <div className="calendar-side">
          <div className="paper-panel day-plans">
            <div className="mini-heading">
              <h2>{dateLabel(selected)}</h2>
              <IconButton label="Add date" onClick={() => show(null)}>
                <Plus size={19} />
              </IconButton>
            </div>
            {dayEvents.length ? (
              dayEvents.map((e) => (
                <button
                  className="event-list"
                  key={e.id}
                  onClick={() => show(e)}
                >
                  <span className="date-dot" />
                  <div>
                    <strong>{titleOf(e)}</strong>
                    <small>
                      {e.data.time || "Anytime"}{" "}
                      {e.data.place && " · " + e.data.place}
                    </small>
                    <span className={"status " + e.data.status}>
                      {e.data.status}
                    </span>
                  </div>
                  <ChevronRight size={17} />
                </button>
              ))
            ) : (
              <p className="muted">Nothing planned yet.</p>
            )}
            <Button variant="secondary" onClick={() => show(null)}>
              <Plus size={16} /> Add to this day
            </Button>
          </div>
          <div className="paper-panel date-ideas">
            <h3>Need a little idea?</h3>
            <p>{idea || "Let chance decide your next adventure."}</p>
            <Button
              variant="secondary"
              onClick={() => {
                const ideas = [
                  "A picnic and a handwritten letter",
                  "Coffee and a bookstore",
                  "A night drive with our playlist",
                  "Make a photo strip together",
                  "A sunset walk",
                  "Try a new dessert spot",
                ];
                const next = ideas.filter((x) => x !== idea);
                setIdea(next[Math.floor(Math.random() * next.length)]);
              }}
            >
              <Shuffle size={16} /> Surprise me
            </Button>
          </div>
          <div className="paper-panel">
            <h3>Coming up</h3>
            {events
              .filter(
                (e) => e.data.date >= start && e.data.status !== "completed",
              )
              .sort((a, b) => a.data.date.localeCompare(b.data.date))
              .slice(0, 5)
              .map((e) => (
                <button
                  key={e.id}
                  className="compact-row"
                  onClick={() => show(e)}
                >
                  <CalendarDays size={17} />
                  <span>{titleOf(e)}</span>
                  <small>{shortDate(e.data.date)}</small>
                </button>
              ))}
            {!events.some(
              (e) => e.data.date >= start && e.data.status !== "completed",
            ) && (
              <p className="muted small">Your future plans will appear here.</p>
            )}
          </div>
        </div>
      </div>
      {open && (
        <Dialog
          title={editing ? "Our date" : "Plan a date"}
          onClose={() => {
            setOpen(false);
            clearTarget();
          }}
        >
          <AsyncForm
            onSubmit={save}
            onCancel={() => {
              setOpen(false);
              clearTarget();
            }}
            secondary={
              editing && (
                <Button
                  variant="ghost"
                  onClick={async () => {
                    if (confirmRemove(titleOf(editing))) {
                      try {
                        await world.remove(editing);
                        setOpen(false);
                        clearTarget();
                        toast("Date removed");
                      } catch (e) {
                        toast(message(e));
                      }
                    }
                  }}
                >
                  <Trash2 size={15} /> Remove
                </Button>
              )
            }
          >
            <Field label="Date idea">
              <input
                required
                name="title"
                defaultValue={editing?.data.title ?? idea}
                placeholder="A little café date"
              />
            </Field>
            <div className="form-grid two">
              <Field label="Date (Malaysia)">
                <input
                  required
                  type="date"
                  name="date"
                  defaultValue={editing?.data.date ?? selected}
                />
              </Field>
              <Field label="Time">
                <input
                  type="time"
                  name="time"
                  defaultValue={editing?.data.time}
                />
              </Field>
            </div>
            <Field label="Place">
              <input
                name="place"
                defaultValue={editing?.data.place}
                placeholder="Somewhere special"
              />
            </Field>
            <div className="form-grid two">
              <Field label="Budget (RM)">
                <input
                  type="number"
                  step=".01"
                  min="0"
                  name="budget"
                  defaultValue={editing?.data.budget}
                />
              </Field>
              <Field label="Status">
                <select
                  name="status"
                  defaultValue={editing?.data.status ?? "proposed"}
                >
                  <option value="proposed">Suggested</option>
                  <option value="confirmed">Confirmed</option>
                  <option value="completed">Completed</option>
                </select>
              </Field>
            </div>
            <Field label="Itinerary / notes">
              <textarea
                rows={3}
                name="notes"
                defaultValue={editing?.data.notes}
              />
            </Field>
            <Field label="Memory album">
              <select name="albumId" defaultValue={editing?.data.albumId ?? ""}>
                <option value="">Not linked</option>
                {kinds(world, "album").map((a) => (
                  <option value={a.id} key={a.id}>
                    {titleOf(a)}
                  </option>
                ))}
              </select>
            </Field>
            {editing &&
              editing.data.albumId &&
              kinds(world, "album").some(
                (a) => a.id === editing.data.albumId,
              ) && (
                <Button
                  variant="secondary"
                  onClick={() => navigate("archive", editing.data.albumId)}
                >
                  <Images size={16} /> Open memory album
                </Button>
              )}
            {editing && (
              <ShareActions
                title={titleOf(editing)}
                shareUrl={linkTo("calendar", editing.id)}
                toast={toast}
              />
            )}
          </AsyncForm>
        </Dialog>
      )}
    </>
  );
}
export function Letters({ world, toast, target, clearTarget }: ScreenProps) {
  const letters = kinds(world, "letter"),
    [tab, setTab] = useState<"inbox" | "sent" | "drafts">("inbox"),
    [selected, setSelected] = useState<string | null>(null),
    [query, setQuery] = useState(""),
    [compose, setCompose] = useState(false),
    [draft, setDraft] = useState<Item | null>(null),
    [envelopeOpen, setEnvelopeOpen] = useState(false),
    [stationery, setStationery] = useState("rose"),
    [sendMode, setSendMode] = useState<"sent" | "draft">("sent");
  const filtered = letters.filter(
    (l) =>
      (tab === "inbox"
        ? l.recipient_id === world.me?.id && l.data.status === "sent"
        : tab === "sent"
          ? l.owner_id === world.me?.id && l.data.status === "sent"
          : l.owner_id === world.me?.id && l.data.status === "draft") &&
      [l.data.title, l.data.body]
        .join(" ")
        .toLowerCase()
        .includes(query.toLowerCase()),
  );
  const active = letters.find((l) => l.id === selected);
  useEffect(() => {
    if (target) {
      const found = letters.find((l) => l.id === target);
      if (found) {
        setTab(
          found.data.status === "draft"
            ? "drafts"
            : found.owner_id === world.me?.id
              ? "sent"
              : "inbox",
        );
        setSelected(found.id);
        setEnvelopeOpen(false);
      }
    }
  }, [target, letters.length]);
  const choose = (l: Item) => {
    setSelected(l.id);
    setEnvelopeOpen(false);
  };
  const openLetter = async () => {
    setEnvelopeOpen(true);
    if (active)
      try {
        await world.markRead(active);
      } catch (e) {
        toast(message(e));
      }
  };
  const startCompose = (l: Item | null) => {
    setDraft(l);
    setStationery(l?.data.stationery || "rose");
    setSendMode("sent");
    setCompose(true);
  };
  const save = async (d: FormData) => {
    const status = sendMode;
    const unlock = val(d, "unlock");
    let unlockAt: string | null = null;
    if (unlock) {
      unlockAt = new Date(unlock + ":00+08:00").toISOString();
      if (status === "sent" && Date.parse(unlockAt) <= Date.now())
        throw Error("Choose a future unlock time, or leave it blank.");
    }
    if (status === "sent" && !world.partner)
      throw Error("Invite your partner before sending a letter.");
    const data = {
      title: val(d, "title"),
      body: val(d, "body"),
      stationery,
      status,
      read: false,
      unlockLocal: unlock,
    };
    const patch = {
      visibility:
        status === "draft" ? ("private" as const) : ("letter" as const),
      recipient_id: status === "draft" ? null : world.partner!.id,
      unlock_at: status === "draft" ? null : unlockAt,
    };
    if (draft) await world.update(draft, data, patch);
    else await world.save("letter", data, patch);
    setCompose(false);
    setDraft(null);
    setTab(status === "draft" ? "drafts" : "sent");
    setSelected(null);
    clearTarget();
    toast(
      status === "draft"
        ? "Draft tucked away"
        : unlockAt
          ? "Letter sealed until the chosen date"
          : "Letter sent with love",
    );
  };
  const unopened = letters.filter(
    (l) =>
      l.recipient_id === world.me?.id &&
      !l.data.read &&
      l.data.status === "sent",
  ).length;
  return (
    <>
      <SectionTitle
        title="Sealed with love"
        subtitle="A mailbox for the words we keep close."
        action={
          <Button onClick={() => startCompose(null)}>
            <PenLine size={17} /> Write a letter
          </Button>
        }
      />
      <div className="mail-layout paper-panel">
        <div className="mail-list">
          <div className="mail-tabs">
            <button
              className={tab === "inbox" ? "active" : ""}
              onClick={() => {
                setTab("inbox");
                setSelected(null);
                clearTarget();
              }}
            >
              Inbox {unopened > 0 && <span>{unopened}</span>}
            </button>
            <button
              className={tab === "sent" ? "active" : ""}
              onClick={() => {
                setTab("sent");
                setSelected(null);
                clearTarget();
              }}
            >
              Sent
            </button>
            <button
              className={tab === "drafts" ? "active" : ""}
              onClick={() => {
                setTab("drafts");
                setSelected(null);
                clearTarget();
              }}
            >
              Drafts
            </button>
          </div>
          <div className="search-field mail-search">
            <Search size={16} />
            <input
              placeholder="Search letters"
              aria-label="Search letters"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <div className="mail-rows">
            {filtered.length ? (
              filtered.map((l) => (
                <button
                  onClick={() => choose(l)}
                  className={
                    "mail-row " + (selected === l.id ? "selected" : "")
                  }
                  key={l.id}
                >
                  <div className="mail-avatar">
                    <Mail size={18} />
                  </div>
                  <div>
                    <div className="mail-row-head">
                      <strong>{titleOf(l)}</strong>
                      {!l.data.read && tab === "inbox" && (
                        <i className="unread" />
                      )}
                    </div>
                    <p>
                      {l.owner_id === world.me?.id
                        ? "To " + (world.partner?.name ?? "your person")
                        : "From " +
                          (world.people.find((p) => p.id === l.owner_id)
                            ?.name ?? "your person")}
                    </p>
                    <small>
                      {l.unlock_at && Date.parse(l.unlock_at) > Date.now()
                        ? "Sealed until " + shortDate(l.unlock_at)
                        : shortDate(l.created_at)}
                    </small>
                  </div>
                </button>
              ))
            ) : (
              <Empty
                icon={<Mail size={24} />}
                title={
                  tab === "drafts"
                    ? "No drafts"
                    : tab === "sent"
                      ? "No sent letters"
                      : "A quiet little mailbox"
                }
              />
            )}
          </div>
        </div>
        <div className="mail-reader">
          {active ? (
            <>
              <div className="mail-reader-top">
                <span className="eyebrow">
                  {active.owner_id === world.me?.id
                    ? "FROM YOU"
                    : "FROM YOUR PERSON"}
                </span>
                <IconButton
                  label="Close letter"
                  onClick={() => {
                    setSelected(null);
                    clearTarget();
                  }}
                >
                  <X size={18} />
                </IconButton>
              </div>
              {active.data.status === "draft" ? (
                <div className="letter-unsealed">
                  <Envelope color={active.data.stationery} />
                  <h2>{titleOf(active)}</h2>
                  <p>Still in your drafts.</p>
                  <Button onClick={() => startCompose(active)}>
                    <PenLine size={16} /> Continue writing
                  </Button>
                  <Button
                    variant="ghost"
                    onClick={async () => {
                      if (confirmRemove("this draft")) {
                        try {
                          await world.remove(active);
                          setSelected(null);
                          toast("Draft removed");
                        } catch (e) {
                          toast(message(e));
                        }
                      }
                    }}
                  >
                    Delete draft
                  </Button>
                </div>
              ) : !envelopeOpen ? (
                <div className="letter-unsealed">
                  <Envelope color={active.data.stationery} />
                  <h2>{titleOf(active)}</h2>
                  <p>
                    {active.unlock_at &&
                    Date.parse(active.unlock_at) > Date.now()
                      ? "Your person can open this on " +
                        new Date(active.unlock_at).toLocaleString("en-MY", {
                          timeZone: "Asia/Kuala_Lumpur",
                        })
                      : "A little letter, just for us."}
                  </p>
                  <Button onClick={() => void openLetter()}>
                    <Heart size={16} /> Open letter
                  </Button>
                </div>
              ) : (
                <div className={"letter-sheet " + active.data.stationery}>
                  <div className="letter-date">
                    {shortDate(active.created_at)}
                  </div>
                  <h2>{titleOf(active)}</h2>
                  <p>{active.data.body}</p>
                  <div className="letter-heart">♡</div>
                  <ShareActions
                    title={titleOf(active)}
                    shareUrl={linkTo("letters", active.id)}
                    toast={toast}
                  />
                  {active.owner_id === world.me?.id && (
                    <Button
                      variant="ghost"
                      onClick={async () => {
                        if (confirmRemove("this letter")) {
                          try {
                            await world.remove(active);
                            setSelected(null);
                            toast("Letter removed");
                          } catch (e) {
                            toast(message(e));
                          }
                        }
                      }}
                    >
                      <Trash2 size={15} /> Remove
                    </Button>
                  )}
                </div>
              )}
            </>
          ) : (
            <div className="letter-unsealed">
              <div className="lace-envelope" aria-hidden />
              <h2>Little love notes</h2>
              <p>
                Select a letter to read it, or write one to your favourite
                person.
              </p>
              <Button variant="secondary" onClick={() => startCompose(null)}>
                Write a letter <ArrowRight size={15} />
              </Button>
            </div>
          )}
        </div>
      </div>
      {compose && (
        <Dialog
          title={draft ? "Continue writing" : "A letter for you"}
          wide
          onClose={() => setCompose(false)}
        >
          <AsyncForm
            onSubmit={save}
            submit={sendMode === "draft" ? "Save draft" : "Seal & send"}
            onCancel={() => setCompose(false)}
          >
            <div className="form-grid two">
              <Field label="To">
                <input readOnly value={world.partner?.name ?? "Your person"} />
              </Field>
              <Field label="Delivery">
                <select
                  value={sendMode}
                  onChange={(e) =>
                    setSendMode(e.target.value as "sent" | "draft")
                  }
                >
                  <option value="sent">Send letter</option>
                  <option value="draft">Keep as draft</option>
                </select>
              </Field>
            </div>
            <Field label="Subject">
              <input
                required
                name="title"
                maxLength={100}
                placeholder="To my favourite person…"
                defaultValue={draft?.data.title}
              />
            </Field>
            <div className="stationery-picks">
              <span>Stationery</span>
              {["rose", "ivory", "lavender", "midnight"].map((c) => (
                <button
                  type="button"
                  key={c}
                  title={c}
                  aria-label={c + " stationery"}
                  aria-pressed={stationery === c}
                  className={c + (stationery === c ? " selected" : "")}
                  onClick={() => setStationery(c)}
                >
                  {stationery === c && <Check size={17} />}
                </button>
              ))}
            </div>
            <Field label="Your letter">
              <textarea
                className={"compose-paper " + stationery}
                required
                name="body"
                rows={9}
                placeholder="My darling, …"
                defaultValue={draft?.data.body}
              />
            </Field>
            <Field label="Unlock date (optional, Malaysia time)">
              <input
                type="datetime-local"
                name="unlock"
                defaultValue={draft?.data.unlockLocal}
              />
            </Field>
            <small className="muted">
              Email shares a private link rather than exposing your words.
              Future-dated letters appear for the recipient when unlocked.
            </small>
          </AsyncForm>
        </Dialog>
      )}
    </>
  );
}
export function Wishlist({ world, toast, target, clearTarget }: ScreenProps) {
  const [tab, setTab] = useState<"wish" | "bucket">("wish"),
    [open, setOpen] = useState(false),
    [editing, setEditing] = useState<Item | null>(null),
    [hideDone, setHideDone] = useState(false);
  const data = kinds(world, tab),
    done = data.filter((i) => i.data.done).length;
  const start = (i: Item | null) => {
    setEditing(i);
    setOpen(true);
  };
  const save = async (d: FormData) => {
    const url = val(d, "url");
    if (url && !safeLink(url)) throw Error("Enter a valid http or https link.");
    const valData = {
      title: val(d, "title"),
      note: val(d, "note"),
      url,
      price: val(d, "price"),
      priority: val(d, "priority"),
      done: editing?.data.done ?? false,
    };
    if (editing) await world.update(editing, valData);
    else await world.save(tab, valData);
    setOpen(false);
    toast("Little wish saved");
  };
  return (
    <>
      <SectionTitle
        title="Little wishes"
        subtitle="Things to look forward to, together."
        action={
          <Button onClick={() => start(null)}>
            <Plus size={17} /> {tab === "wish" ? "Add wish" : "Add adventure"}
          </Button>
        }
      />
      <div className="wishlist-header">
        <div className="segmented">
          <button
            className={tab === "wish" ? "active" : ""}
            onClick={() => setTab("wish")}
          >
            <Gift size={16} /> Wishlist
          </button>
          <button
            className={tab === "bucket" ? "active" : ""}
            onClick={() => setTab("bucket")}
          >
            <Heart size={16} /> Bucket list
          </button>
        </div>
        <label className="check-label">
          <input
            type="checkbox"
            checked={hideDone}
            onChange={(e) => setHideDone(e.target.checked)}
          />{" "}
          Hide completed
        </label>
      </div>
      <div className="wish-summary paper-panel">
        <div>
          <h2>
            {tab === "wish" ? "Things we dream of" : "Before we grow old"}
          </h2>
          <p>
            {done} of {data.length} completed
          </p>
        </div>
        <div className="progress-track">
          <div
            style={{
              width: (data.length ? (100 * done) / data.length : 0) + "%",
            }}
          />
        </div>
      </div>
      <div className="wishlist-list paper-panel">
        {data
          .filter((i) => !hideDone || !i.data.done)
          .map((i) => (
            <div
              className={"wish-row " + (i.data.done ? "completed" : "")}
              key={i.id}
            >
              <button
                aria-label={
                  (i.data.done ? "Uncomplete " : "Complete ") + titleOf(i)
                }
                className={"wish-check " + (i.data.done ? "checked" : "")}
                onClick={async () => {
                  try {
                    await world.update(i, { done: !i.data.done });
                  } catch (e) {
                    toast(message(e));
                  }
                }}
              >
                {i.data.done && <Check size={17} />}
              </button>
              <button className="wish-info" onClick={() => start(i)}>
                <strong>{titleOf(i)}</strong>
                <small>
                  {i.data.note || i.data.priority || "A little wish"}
                  {i.data.price ? " · RM " + i.data.price : ""}
                </small>
              </button>
              {safeLink(i.data.url || "") && (
                <a
                  className="icon-button"
                  title="Open wish link"
                  href={safeLink(i.data.url)}
                  target="_blank"
                  rel="noreferrer"
                >
                  <ExternalLink size={16} />
                </a>
              )}
              <IconButton label={"Edit " + titleOf(i)} onClick={() => start(i)}>
                <Ellipsis size={20} />
              </IconButton>
            </div>
          ))}
        {!data.filter((i) => !hideDone || !i.data.done).length && (
          <Empty
            icon={<Gift size={27} />}
            title="Nothing on this list yet."
            action={
              <Button variant="secondary" onClick={() => start(null)}>
                Add something
              </Button>
            }
          />
        )}
      </div>
      {open && (
        <Dialog
          title={
            editing
              ? "Edit wish"
              : tab === "wish"
                ? "A new little wish"
                : "A new adventure"
          }
          onClose={() => setOpen(false)}
        >
          <AsyncForm
            onSubmit={save}
            onCancel={() => setOpen(false)}
            secondary={
              editing && (
                <Button
                  variant="ghost"
                  onClick={async () => {
                    if (confirmRemove(titleOf(editing))) {
                      try {
                        await world.remove(editing);
                        setOpen(false);
                      } catch (e) {
                        toast(message(e));
                      }
                    }
                  }}
                >
                  <Trash2 size={15} /> Remove
                </Button>
              )
            }
          >
            <Field label="What would we love?">
              <input
                required
                name="title"
                maxLength={120}
                defaultValue={editing?.data.title}
              />
            </Field>
            <Field label="Little note">
              <textarea
                name="note"
                rows={3}
                defaultValue={editing?.data.note}
              />
            </Field>
            {tab === "wish" && (
              <>
                <Field label="Link (optional)">
                  <input
                    type="url"
                    name="url"
                    defaultValue={editing?.data.url}
                  />
                </Field>
                <div className="form-grid two">
                  <Field label="Price (RM)">
                    <input
                      name="price"
                      type="number"
                      step=".01"
                      min="0"
                      defaultValue={editing?.data.price}
                    />
                  </Field>
                  <Field label="Priority">
                    <select
                      name="priority"
                      defaultValue={editing?.data.priority || "Whenever"}
                    >
                      <option>Whenever</option>
                      <option>Soon</option>
                      <option>Special occasion</option>
                    </select>
                  </Field>
                </div>
              </>
            )}
          </AsyncForm>
        </Dialog>
      )}
    </>
  );
}
export function Fridge({ world, toast, navigate, personal = false }: ScreenProps & { personal?: boolean }) {
  const subject = nickname(world.partner?.name);
  const items = personal
    ? kinds(world, "journal").filter(i => i.owner_id === world.me?.id && i.visibility === "private" && i.data.notebook === "partner-board")
    : kinds(world, "fridge");
  const finish = kinds(world, "setting").find(i => i.data.type === "fridge-colour");
  const colour = Object.values(finishes).find(c => c === finish?.data.colour) || finishes.Silver;
  const [picker, setPicker] = useState(false);
  const [working, setWorking] = useState(false);
  const [category, setCategory] = useState("");
  const [kind, setKind] = useState("note");
  const uploadInput = useRef<HTMLInputElement>(null);
  const [uploadKind, setUploadKind] = useState("sticker");
  const photos = kinds(world, "photo").filter(p => !p.data.mime?.startsWith("video/")),
    [open, setOpen] = useState(false),
    [edit, setEdit] = useState<Item | null>(null),
    [selected, setSelected] = useState<string | null>(null),
    [list, setList] = useState(false),
    [positions, setPositions] = useState<
      Record<string, Record<string, number>>
    >({}),
    drag = useRef<{
      id: string;
      dx: number;
      dy: number;
      parent: DOMRect;
      moved?: boolean;
    } | null>(null),
    board = useRef<HTMLDivElement>(null);
  const active = items.find((i) => i.id === selected);
  const start = (i: Item | null, preset = "") => {
    setEdit(i);
    setCategory(i?.data.category || preset);
    setKind(i?.data.type || "note");
    setOpen(true);
  };
  const topLayer = Math.max(0, ...items.map(i => Number(i.data.layer) || 0)) + 1;
  async function pin(data: Record<string, unknown>) {
    const item = await world.save(personal ? "journal" : "fridge", {
      ...data, ...(personal ? { notebook: "partner-board" } : {}),
      x: 5 + (items.length % 3) * 29, y: 6 + (Math.floor(items.length / 3) % 3) * 29,
      rotation: items.length % 2 ? 3 : -3, scale: 1, layer: topLayer,
    }, { visibility: personal ? "private" : "shared" });
    setSelected(item.id);
    setList(false);
  }
  async function decorate(data: Record<string, unknown>, file?: File) {
    setWorking(true);
    try {
      if (file) data.image = await makeDecoration(file);
      await pin(data);
      setPicker(false);
    } catch (e) { toast(message(e)); }
    finally { setWorking(false); }
  }
  async function paint(colour: string) {
    setWorking(true);
    try {
      if (finish) await world.update(finish, { colour });
      else await world.save("setting", { type: "fridge-colour", colour });
    } catch (e) { toast(message(e)); }
    finally { setWorking(false); }
  }
  const save = async (d: FormData) => {
    const data = {
      title: val(d, "title") || category, body: val(d, "body"), category,
      color: val(d, "color"), type: kind, photoId: val(d, "photoId"),
    };
    if (edit) await world.update(edit, data);
    else await pin(data);
    setOpen(false);
    toast(personal ? "Saved privately" : "Pinned to the fridge");
  };
  const remove = async (i: Item) => {
    if (confirmRemove(titleOf(i))) {
      try {
        await world.remove(i);
        setSelected(null);
        toast(personal ? "Removed from notebook" : "Removed from fridge");
      } catch (e) {
        toast(message(e));
      }
    }
  };
  const drafts = useRef<Record<string, Record<string, number>>>({});
  function preview(id: string, patch: Record<string, number>) {
    drafts.current[id] = { ...drafts.current[id], ...patch };
    setPositions({ ...drafts.current });
  }
  function discard(id: string) {
    delete drafts.current[id];
    setPositions({ ...drafts.current });
  }
  async function commit(i: Item) {
    const patch = drafts.current[i.id];
    if (!patch) return;
    await adjust(i, patch);
    if (drafts.current[i.id] === patch) discard(i.id);
  }
  const adjust = async (i: Item, patch: Record<string, any>) => {
    try {
      await world.update(i, patch);
    } catch (e) {
      toast(message(e));
    }
  };
  return (
    <>
      <SectionTitle
        title={personal ? subject : "Our fridge"}
        subtitle={personal ? "Only you can see these pages about " + subject + "." : "Leave a little something for each other."}
        action={
          <>
            <Button variant="secondary" onClick={() => setList(!list)}>
              {list ? "Board view" : "List view"}
            </Button>
            <Button variant="secondary" onClick={() => setPicker(true)}>
              <Gift size={17} /> Stickers
            </Button>
            <Button variant="secondary" disabled={working} onClick={() => {
              setUploadKind("print"); uploadInput.current?.click();
            }}>
              <ImagePlus size={17} /> Add photo
            </Button>
            <Button onClick={() => start(null)}>
              <Plus size={17} /> {personal ? "Add a detail" : "Pin a note"}
            </Button>
          </>
        }
      />
      <input ref={uploadInput} type="file" hidden accept="image/*" aria-label="Upload board picture"
        onChange={e => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void decorate({ title: file.name.replace(/\.[^.]+$/, "").slice(0,65), type: uploadKind }, file);
        }} />
      {picker && (
        <Dialog title="Sticker drawer" onClose={() => setPicker(false)}>
          <Button disabled={working} onClick={() => {
            setUploadKind("sticker"); uploadInput.current?.click();
          }}><ImagePlus size={17} /> Upload my sticker</Button>
          <p className="small muted">Choose a transparent PNG for a cutout. Uploads stay on this board.</p>
          <div className="sticker-drawer">
            {stickers.map(sticker => (
              <button key={sticker.src} disabled={working} onClick={() => void decorate({
                type: "sticker", title: sticker.name, sticker: sticker.src,
              })}>
                <img src={sticker.src} loading="lazy" alt="" />
                {sticker.name}
              </button>
            ))}
          </div>
        </Dialog>
      )}
      {personal ? (
        <div className="detail-tabs">
          {favourites.map(label => <button key={label} onClick={() => start(null, label)}>{label}</button>)}
        </div>
      ) : (
        <div className="fridge-palette">
          <span>Fridge colour</span>
          {Object.entries(finishes).map(([name, value]) => (
            <button key={name} title={name} aria-pressed={colour === value} disabled={working}
              style={{ backgroundColor: value }} onClick={() => void paint(value)}>
              {value === colour && <Check size={16} />}
            </button>
          ))}
        </div>
      )}
      {working && <p role="status">Saving...</p>}
      <div className="fridge-layout">
        <div className={"fridge-board " + (personal ? "private-book" : "painted-fridge")} style={{ "--finish": colour } as React.CSSProperties} ref={board}>
          <div className="fridge-top">
            <span>{personal ? "All about " + subject : "adiosciaociao"}</span>
            <i>{personal ? "PRIVATE" : "No. 02"}</i>
          </div>
          {list ? (
            <div className="fridge-access-list">
              {items.map((i) => (
                <div className="fridge-list-row" key={i.id}>
                  <Pin size={17} />
                  <span>{titleOf(i)}{personal && i.data.body ? " - " + (i.data.category === "Birthday" ? dateLabel(i.data.body) : i.data.body) : ""}</span>
                  <IconButton
                    label="Select item"
                    onClick={() => setSelected(i.id)}
                  >
                    <Move size={17} />
                  </IconButton>
                  <IconButton label="Edit item" onClick={() => start(i)}>
                    <PenLine size={17} />
                  </IconButton>
                </div>
              ))}
              {!items.length && <Empty title={personal ? "Your first blank page" : "Your fridge is empty."} />}
            </div>
          ) : (
            <div className="fridge-surface" aria-label={personal ? "Private notebook" : "Shared fridge canvas"}>
              {items.map((i) => {
                const pos = { ...i.data, ...positions[i.id] },
                  image = boardImage(i.data),
                  photo = photos.find((p) => p.id === i.data.photoId);
                return (
                  <div
                    key={i.id}
                    className={
                      "fridge-object " +
                      (image ? (i.data.type === "sticker" ? "cutout" : "instant-print") : i.data.type === "photo"
                        ? "photo-object"
                        : i.data.color || "rose") +
                      (selected === i.id ? " selected" : "")
                    }
                    style={{
                      zIndex: Number(i.data.layer) || 0,
                      left: pos.x + "%",
                      top: pos.y + "%",
                      transform:
                        "rotate(" +
                        (pos.rotation || 0) +
                        "deg) scale(" +
                        (pos.scale || 1) +
                        ")",
                    }}
                    tabIndex={0}
                    role="button"
                    aria-label={titleOf(i) + ", select or drag"}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setSelected(i.id);
                      }
                    }}
                    onPointerDown={(e) => {
                      if (!e.isPrimary) return;
                      const p =
                        e.currentTarget.parentElement!.getBoundingClientRect();
                      drag.current = {
                        id: i.id,
                        dx: e.clientX - (p.left + (pos.x * p.width) / 100),
                        dy: e.clientY - (p.top + (pos.y * p.height) / 100),
                        parent: p,
                      };
                      setSelected(i.id);
                      e.currentTarget.setPointerCapture(e.pointerId);
                    }}
                    onPointerMove={(e) => {
                      const d = drag.current;
                      if (!d || d.id !== i.id) return;
                      const x = within(
                          ((e.clientX - d.parent.left - d.dx) /
                            d.parent.width) *
                            100,
                          0,
                          72,
                        ),
                        y = within(
                          ((e.clientY - d.parent.top - d.dy) /
                            d.parent.height) *
                            100,
                          0,
                          75,
                        );
                      d.moved = true;
                      preview(i.id, {x, y});
                    }}
                    onPointerUp={() => {
                      if (drag.current?.id === i.id) {
                        if (drag.current.moved) void commit(i);
                        drag.current = null;
                      }
                    }}
                    onPointerCancel={() => {
                      discard(i.id);
                      drag.current = null;
                    }}
                  >
                    {!image && <span className="magnet">&hearts;</span>}
                    {image ? <img src={image} draggable={false} alt={titleOf(i)} /> : i.data.type === "photo" ? (
                      <>
                        <Photo
                          item={photo ?? ({ ...i, data: {} } as Item)}
                          cloud={world.cloud}
                        />
                        <small>{titleOf(i)}</small>
                      </>
                    ) : (
                      <>
                        <strong>{titleOf(i)}</strong>
                        <p>{i.data.category === "Birthday" ? dateLabel(i.data.body) : i.data.body}</p>
                      </>
                    )}
                  </div>
                );
              })}
              {!items.length && (
                <div className="fridge-empty">
                  <span className="lace-pin" aria-hidden />
                  <p>{personal ? "Choose a favourite above to start your notebook." : "Pin a little keepsake to begin."}</p>
                </div>
              )}
            </div>
          )}
        </div>
        <div className="paper-panel fridge-controls">
          <h3>{personal ? "My private notes" : "Our keepsakes"}</h3>
          <p className="muted small">
            Drag a note or use the controls below. Changes are saved.
          </p>
          {active ? (
            <>
              <h2>{titleOf(active)}</h2>
              {active.data.body && <p className="detail-body">{active.data.category === "Birthday" ? dateLabel(active.data.body) : active.data.body}</p>}
              <Button variant="secondary" onClick={() => void adjust(active, { layer: topLayer })}>Bring to front</Button>
              {([
                ["x", "Horizontal position", 0, 72, 1],
                ["y", "Vertical position", 0, 75, 1],
                ["rotation", "Rotation", -25, 25, 1],
                ["scale", "Size", 0.35, 1.6, 0.05],
              ] as const).map(([key, label, min, max, step]) => (
                <Field label={label} key={key}>
                  <input type="range" min={min} max={max} step={step}
                    value={positions[active.id]?.[key] ?? active.data[key] ?? (key === "scale" ? 1 : 0)}
                    onChange={e => preview(active.id, { [key]: Number(e.target.value) })}
                    onPointerUp={() => void commit(active)}
                    onKeyUp={() => void commit(active)}
                    onBlur={() => void commit(active)}
                    onPointerCancel={() => discard(active.id)}
                  />
                </Field>
              ))}
              <div className="action-row">
                <Button variant="secondary" onClick={() => start(active)}>
                  <PenLine size={15} /> Edit
                </Button>
                <Button variant="ghost" onClick={() => void remove(active)}>
                  <Trash2 size={15} /> Remove
                </Button>
              </div>
            </>
          ) : (
            <p>Select a note to arrange or edit it.</p>
          )}
          <Button variant="secondary" onClick={() => start(null)}>
            <Plus size={16} /> Pin something
          </Button>
          {!personal && <Button variant="ghost" onClick={() => navigate("archive")}>
            <Images size={16} /> Open our archive
          </Button>}
        </div>
      </div>
      {open && (
        <Dialog
          title={edit ? "Edit keepsake" : personal ? category || "A little detail" : "Pin a little something"}
          onClose={() => setOpen(false)}
        >
          <AsyncForm onSubmit={save} onCancel={() => setOpen(false)}>
            <Field label="Title">
              <input
                required
                name="title"
                defaultValue={edit?.data.title || category}
                maxLength={65}
              />
            </Field>
            {!personal && !boardImage(edit?.data || {}) && <>
            <Field label="Type">
              <select name="type" value={kind} onChange={e => setKind(e.target.value)}>
                <option value="note">Handwritten note</option>
                <option value="photo">Photo from archive</option>
              </select>
            </Field>
            {kind === "photo" && <Field label="Photo from archive">
              <select required name="photoId" defaultValue={edit?.data.photoId || ""}>
                <option value="">Choose a photo</option>
                {photos.map((p) => (
                  <option value={p.id} key={p.id}>
                    {titleOf(p)}
                  </option>
                ))}
              </select>
            </Field>}
            </>}
            {kind === "note" && <>
            <Field label={category || "Message"}>
              {category === "Birthday" ? <input required type="date" name="body" defaultValue={edit?.data.body} /> : <textarea name="body" required={personal} rows={3} maxLength={3000} defaultValue={edit?.data.body} />}
            </Field>
            <Field label="Paper colour">
              <select name="color" defaultValue={edit?.data.color ?? "rose"}>
                <option value="rose">Pink</option>
                <option value="ivory">Ivory</option>
                <option value="olive">Olive</option>
                <option value="lavender">Lavender</option>
              </select>
            </Field>
            </>}
          </AsyncForm>
        </Dialog>
      )}
    </>
  );
}
export function Notebooks({ world, toast }: ScreenProps) {
  const bookNames = [
    ["Our Story", "rose"],
    ["Dear Diary", "ivory"],
    ["Date Diaries", "olive"],
    ["Future Us", "lavender"],
    ["Things I Love About You", "midnight"],
  ];
  const [book, setBook] = useState("Our Story"),
    [open, setOpen] = useState(false),
    [edit, setEdit] = useState<Item | null>(null);
  const entries = kinds(world, "journal").filter(
    (i) => i.data.notebook === book,
  );
  const save = async (d: FormData) => {
    const data = {
      title: val(d, "title"),
      body: val(d, "body"),
      date: val(d, "date"),
      notebook: book,
    };
    const visibility =
      val(d, "visibility") === "private"
        ? ("private" as const)
        : ("shared" as const);
    if (edit) await world.update(edit, data, { visibility });
    else await world.save("journal", data, { visibility });
    setOpen(false);
    toast("Page saved");
  };
  return (
    <>
      <SectionTitle
        title="Our notebooks"
        subtitle="Pages for things we want to remember."
        action={
          <Button
            onClick={() => {
              setEdit(null);
              setOpen(true);
            }}
          >
            <NotebookPen size={17} /> New page
          </Button>
        }
      />
      <div className="notebook-shelf">
        {bookNames.map(([name, color]) => (
          <button
            className={"shelf-book " + (book === name ? "selected" : "")}
            onClick={() => setBook(name)}
            key={name}
          >
            <NotebookArt color={color} title={name} />
            <span>{name}</span>
          </button>
        ))}
      </div>
      <div className="mini-heading">
        <h2>{book}</h2>
        <small>{entries.length} pages</small>
      </div>
      <div className="journal-list">
        {entries.map((i) => (
          <button
            key={i.id}
            className="journal-page paper-panel"
            onClick={() => {
              setEdit(i);
              setOpen(true);
            }}
          >
            <div>
              <small>
                {dateLabel(i.data.date)}
                {i.visibility === "private" ? " · Private" : ""}
              </small>
              <h3>{titleOf(i)}</h3>
              <p>{i.data.body}</p>
            </div>
            <ChevronRight size={18} />
          </button>
        ))}
        {!entries.length && (
          <Empty
            icon={<NotebookPen size={27} />}
            title="An unwritten page"
            description="Start with the first few words."
            action={
              <Button
                variant="secondary"
                onClick={() => {
                  setEdit(null);
                  setOpen(true);
                }}
              >
                Write a page
              </Button>
            }
          />
        )}
      </div>
      {open && (
        <Dialog
          title={edit ? "Edit notebook page" : "A new page"}
          wide
          onClose={() => setOpen(false)}
        >
          <AsyncForm
            onSubmit={save}
            onCancel={() => setOpen(false)}
            secondary={
              edit && (
                <Button
                  variant="ghost"
                  onClick={async () => {
                    if (confirmRemove(titleOf(edit))) {
                      try {
                        await world.remove(edit);
                        setOpen(false);
                      } catch (e) {
                        toast(message(e));
                      }
                    }
                  }}
                >
                  <Trash2 size={15} /> Remove
                </Button>
              )
            }
          >
            <Field label="Page title">
              <input required name="title" defaultValue={edit?.data.title} />
            </Field>
            <div className="form-grid two">
              <Field label="Date">
                <input
                  type="date"
                  name="date"
                  defaultValue={edit?.data.date ?? today()}
                />
              </Field>
              <Field label="Only you or both of you?">
                <select
                  name="visibility"
                  defaultValue={
                    edit?.visibility ??
                    (book === "Dear Diary" ? "private" : "shared")
                  }
                >
                  <option value="shared">Both of us</option>
                  <option value="private">Only me</option>
                </select>
              </Field>
            </div>
            <Field label="Entry">
              <textarea
                required
                name="body"
                rows={9}
                className="lined-paper"
                defaultValue={edit?.data.body}
              />
            </Field>
          </AsyncForm>
        </Dialog>
      )}
    </>
  );
}
export function Soundtrack({ world, toast }: ScreenProps) {
  const [open, setOpen] = useState(false),
    [edit, setEdit] = useState<Item | null>(null),
    songs = kinds(world, "song");
  return (
    <>
      <SectionTitle
        title="Our soundtrack"
        subtitle="A little collection of songs that remind us of each other."
        action={
          <Button
            onClick={() => {
              setEdit(null);
              setOpen(true);
            }}
          >
            <Plus size={17} /> Add song
          </Button>
        }
      />
      <div className="soundtrack-intro paper-panel">
        <div className="record-art">
          <div>
            <span>♡</span>
          </div>
        </div>
        <div>
          <h2>For the two of us</h2>
          <p>
            Keep links to the songs and playlists you love. Open them in their
            original service to listen.
          </p>
        </div>
      </div>
      <div className="paper-panel song-list">
        {songs.map((s) => (
          <div key={s.id} className="wish-row">
            <span className="mini-icon">
              <Music size={18} />
            </span>
            <button
              className="wish-info"
              onClick={() => {
                setEdit(s);
                setOpen(true);
              }}
            >
              <strong>{titleOf(s)}</strong>
              <small>
                {s.data.artist} {s.data.note ? " · " + s.data.note : ""}
              </small>
            </button>
            {safeLink(s.data.url) && (
              <a
                aria-label="Open music link"
                href={safeLink(s.data.url)}
                className="icon-button"
                target="_blank"
                rel="noreferrer"
              >
                <ExternalLink size={17} />
              </a>
            )}
            <IconButton
              label="Edit song"
              onClick={() => {
                setEdit(s);
                setOpen(true);
              }}
            >
              <Ellipsis size={20} />
            </IconButton>
          </div>
        ))}
        {!songs.length && (
          <Empty
            icon={<Music size={27} />}
            title="No songs yet."
            action={
              <Button
                variant="secondary"
                onClick={() => {
                  setEdit(null);
                  setOpen(true);
                }}
              >
                Add our first song
              </Button>
            }
          />
        )}
      </div>
      {open && (
        <Dialog
          title={edit ? "Edit song" : "A song for us"}
          onClose={() => setOpen(false)}
        >
          <AsyncForm
            onSubmit={async (d) => {
              const url = val(d, "url");
              if (!safeLink(url)) throw Error("Enter a valid music link.");
              const data = {
                title: val(d, "title"),
                artist: val(d, "artist"),
                url,
                note: val(d, "note"),
              };
              if (edit) await world.update(edit, data);
              else await world.save("song", data);
              setOpen(false);
              toast("Song saved");
            }}
            onCancel={() => setOpen(false)}
            secondary={
              edit && (
                <Button
                  variant="ghost"
                  onClick={async () => {
                    if (confirmRemove(titleOf(edit))) {
                      try {
                        await world.remove(edit);
                        setOpen(false);
                      } catch (e) {
                        toast(message(e));
                      }
                    }
                  }}
                >
                  <Trash2 size={15} /> Remove
                </Button>
              )
            }
          >
            <Field label="Song / playlist">
              <input required name="title" defaultValue={edit?.data.title} />
            </Field>
            <Field label="Artist">
              <input name="artist" defaultValue={edit?.data.artist} />
            </Field>
            <Field label="Music service link">
              <input
                required
                type="url"
                name="url"
                defaultValue={edit?.data.url}
              />
            </Field>
            <Field label="Why it reminds us">
              <textarea name="note" rows={3} defaultValue={edit?.data.note} />
            </Field>
          </AsyncForm>
        </Dialog>
      )}
    </>
  );
}
export function SettingsPage({
  world,
  toast,
  theme,
  setTheme,
}: {
  world: World;
  toast: (s: string) => void;
  theme: string;
  setTheme: (s: string) => void;
}) {
  const relation = kinds(world, "setting").find(
      (i) => i.data.type === "relationship",
    ),
    [name, setName] = useState(world.me?.name ?? ""),
    [since, setSince] = useState(relation?.data.anniversary ?? ""),
    picker = useRef<HTMLInputElement>(null),
    [portrait, setPortrait] = useState<string | null | undefined>(undefined),
    [processing, setProcessing] = useState(false),
    [driveStatus, setDriveStatus] = useState("Not checked");
  useEffect(() => {
    setName(world.me?.name ?? "");
  }, [world.me?.id, world.me?.name]);
  useEffect(() => {
    setSince(relation?.data.anniversary ?? "");
  }, [relation?.data.anniversary]);
  const picture = portrait === undefined ? world.me?.avatar : portrait;
  return (
    <>
      <SectionTitle
        title="Make it ours"
        subtitle="Personalise the little world we share."
      />
      <div className="settings-grid">
        <div className="paper-panel settings-panel">
          <h2>Our profile</h2>
          <div className="profile-portraits">
            <button type="button" className="portrait-picker" aria-label="Choose my profile photo"
              disabled={processing} onClick={() => picker.current?.click()}>
              <span><Portrait name={name} avatar={picture} /></span>
              <Camera size={26} aria-hidden />
            </button>
            <Heart size={19} />
            <span><Portrait {...world.partner} /></span>
          </div>
          <AsyncForm
            submit="Save profile"
            onSubmit={async () => {
              if (!name.trim()) throw Error("Enter a name.");
              if (processing) throw Error("Wait for the photo to finish loading.");
              await world.saveProfile(name.trim(), picture ?? null);
              if (relation && since !== (relation.data.anniversary ?? ""))
                await world.update(relation, {
                  type: "relationship",
                  anniversary: since,
                });
              else if (!relation && since)
                await world.save("setting", {
                  type: "relationship",
                  anniversary: since,
                });
              toast("Profile saved");
            }}
          >
            <button type="button" className="text-link photo-choice" disabled={processing}
              onClick={() => picker.current?.click()}>
              {processing ? "Preparing photo..." : picture ? "Change my photo" : "Upload my photo"}
            </button>
            <input hidden ref={picker} aria-label="Your profile picture"
                type="file"
                accept="image/*"
                disabled={processing}
                onChange={async (event) => {
                  const file = event.target.files?.[0];
                  event.target.value = "";
                  if (!file) return;
                  setProcessing(true);
                  try {
                    const photo = await compressImage(file, 240);
                    const reader = new FileReader();
                    const url = await new Promise<string>((resolve, reject) => {
                      reader.onload = () => resolve(String(reader.result));
                      reader.onerror = () => reject(Error("Could not read the picture."));
                      reader.readAsDataURL(photo);
                    });
                    setPortrait(url);
                  } catch (error) {
                    toast(message(error));
                  } finally {
                    setProcessing(false);
                  }
                }}
              />
            {picture && (
              <button type="button" className="text-link" disabled={processing} onClick={() => setPortrait(null)}>
                Remove my picture
              </button>
            )}
            <p className="small muted">Your picture is on the left. Choose a photo, then tap Save profile.</p>
            <Field label="Your nickname">
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                maxLength={35}
              />
            </Field>
            <Field label="Together since">
              <input
                type="date"
                value={since}
                max={today()}
                onChange={(e) => setSince(e.target.value)}
              />
            </Field>
            <p className="muted small">
              Your nickname and shared anniversary appear on the home screen.
            </p>
          </AsyncForm>
        </div>
        <div className="paper-panel settings-panel">
          <h2>Our dressing room</h2>
          <div className="theme-options">
            {[
              ["rose", "Romantic blush"],
              ["midnight", "Midnight"],
              ["garden", "Secret garden"],
            ].map(([k, label]) => (
              <button
                key={k}
                className={
                  "theme-choice " + k + (theme === k ? " selected" : "")
                }
                aria-pressed={theme === k}
                onClick={() => setTheme(k)}
              >
                <div>
                  <span>ciaociao</span>
                  <Heart size={16} />
                </div>
                <strong>{label}</strong>
                {theme === k && <CheckCircle2 size={16} />}
              </button>
            ))}
          </div>
          <p className="muted small">
            Themes are saved on this device for each user. The memories stay
            shared.
          </p>
        </div>
        <div className="paper-panel settings-panel">
          <h2>Storage & privacy</h2>
          <div className="connection-row">
            <Cloud size={23} />
            <div>
              <strong>Google Drive</strong>
              <small>{driveStatus}</small>
            </div>
            <Button
              variant="secondary"
              disabled={!world.cloud}
              onClick={async () => {
                setDriveStatus("Checking…");
                try {
                  const r = await request("/api/drive/status");
                  const j = await r.json();
                  setDriveStatus(
                    j.connected
                      ? "Connected to private Drive"
                      : "Not configured",
                  );
                } catch (e) {
                  setDriveStatus(message(e));
                }
              }}
            >
              <RefreshCw size={16} /> Check
            </Button>
          </div>
          <p>
            {world.cloud
              ? "Files are staged privately until you transfer a file, album or archive to Drive. Credentials must be set by the hosting owner."
              : "Local preview only. Files are kept in this browser. Configure Supabase and Google Drive using the README before using real photos."}
          </p>
          <Button
            variant="secondary"
            onClick={() => {
              const data = JSON.stringify(
                { exportedAt: new Date().toISOString(), items: world.items },
                null,
                2,
              );
              downloadBlob(
                new Blob([data], { type: "application/json" }),
                "adiosciaociao-data.json",
              );
              toast("Data exported (photo files not included).");
            }}
          >
            <Download size={16} /> Export data
          </Button>
          <p className="muted small">
            Export includes visible record metadata and text, not image files.
            Keep the export in a private place.
          </p>
        </div>
        <div className="paper-panel settings-panel">
          <h2>{world.cloud ? "Your account" : "Preview controls"}</h2>
          <p>
            {world.cloud
              ? "Signed in to a private invited account."
              : "This is a local preview, with sample content. Switch between two preview identities to try the inbox; this is not secure authentication."}
          </p>
          {world.cloud ? (
            <Button variant="secondary" onClick={() => void world.signOut()}>
              <LogOut size={16} /> Sign out
            </Button>
          ) : (
            <>
              <Field label="Preview as">
                <select
                  value={world.me?.id}
                  onChange={(e) => world.switchLocal(e.target.value)}
                >
                  {world.people.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Button
                variant="secondary"
                onClick={() => {
                  if (confirmRemove("all sample content")) {
                    world.clearDemo();
                    toast("Sample content removed");
                  }
                }}
              >
                <Trash2 size={16} /> Clear sample content
              </Button>
            </>
          )}
          <p className="muted small">
            On iPhone, open Safari’s Share menu and select Add to Home Screen.
          </p>
        </div>
      </div>
    </>
  );
}
