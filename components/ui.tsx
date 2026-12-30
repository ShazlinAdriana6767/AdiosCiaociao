"use client";
import { videoExtension } from "@/lib/media";
import {
  useEffect,
  useState,
  useRef,
  useId,
  cloneElement,
  isValidElement,
  ReactNode,
  ReactElement,
} from "react";
import {
  X,
  Mail,
  Link,
  Download,
  CirclePlay,
  Image as ImageIcon,
  Heart,
  Plus,
  Check,
  LoaderCircle,
} from "lucide-react";
import type { Item } from "@/lib/model";
import { photoBlob, downloadBlob } from "@/lib/backend";

export function Button({
  children,
  onClick,
  variant = "primary",
  type = "button",
  disabled = false,
  className = "",
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost";
  children: ReactNode;
}) {
  return (
    <button
      {...rest}
      type={type}
      disabled={disabled}
      className={"button " + variant + " " + className}
      onClick={onClick}
    >
      {children}
    </button>
  );
}
export function IconButton({
  label,
  children,
  onClick,
  disabled = false,
  className = "",
}: {
  label: string;
  children: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <button
      title={label}
      aria-label={label}
      className={"icon-button " + className}
      onClick={onClick}
      disabled={disabled}
    >
      {children}
    </button>
  );
}
export function SectionTitle({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
}) {
  return (
    <div className="section-title">
      <div>
        <h1>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {action && <div className="section-actions">{action}</div>}
    </div>
  );
}
export function Empty({
  title,
  description,
  action,
  icon,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <div className="empty">
      <div className="empty-icon">{icon ?? <Heart size={28} />}</div>
      <h3>{title}</h3>
      {description && <p>{description}</p>}
      {action}
    </div>
  );
}
export function Dialog({
  title,
  children,
  onClose,
  wide = false,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (el && !el.open) el.showModal();
    return () => {
      if (el?.open) el.close();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className={"dialog " + (wide ? "wide" : "")}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
    >
      <div className="dialog-inner">
        <div className="dialog-head">
          <h2>{title}</h2>
          <IconButton label="Close" onClick={onClose}>
            <X size={20} />
          </IconButton>
        </div>
        {children}
      </div>
    </dialog>
  );
}
export function Field({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {isValidElement(children)
        ? cloneElement(children as ReactElement<{ id?: string }>, { id })
        : children}
    </div>
  );
}
export function FormError({ message }: { message: string }) {
  return message ? (
    <p role="alert" className="form-error">
      {message}
    </p>
  ) : null;
}
export function FolderArt({ color = "rose" }: { color?: string }) {
  return (
    <div aria-hidden className={"folder-art " + color}>
      <div className="folder-tab" />
      <div className="folder-paper" />
      <div className="folder-front">
        <i className="lace-band" />
        <span>♡</span>
      </div>
    </div>
  );
}
export function Envelope({
  color = "rose",
  open = false,
}: {
  color?: string;
  open?: boolean;
}) {
  return (
    <div
      aria-hidden
      className={"envelope-art " + color + (open ? " opened" : "")}
    >
      <div className="envelope-letter" />
      <div className="envelope-body" />
      <div className="envelope-flap" />
      <div className="wax-seal">♡</div>
    </div>
  );
}
export function NotebookArt({
  color = "rose",
  title,
}: {
  color?: string;
  title: string;
}) {
  return (
    <div className={"notebook-art " + color} aria-hidden>
      <span className="notebook-label">{title}</span>
      <i />
    </div>
  );
}
export function Photo({
  item,
  cloud,
  className = "",
  alt,
  fit = "cover",
}: {
  item: Item;
  cloud: boolean;
  className?: string;
  alt?: string;
  fit?: "cover" | "contain";
}) {
  const video = videoExtension(item.data.mime);
  const preview = Boolean(video && fit !== "contain");
  const [url, setUrl] = useState(""),
    [failed, setFailed] = useState(false);
  useEffect(() => {
    let cancelled = false;
    let created = "";
    setUrl("");
    setFailed(false);
    if (preview) return;
    photoBlob(item, cloud)
      .then((b) => {
        if (b && !cancelled) {
          created = URL.createObjectURL(b);
          setUrl(created);
        } else if (!b && !cancelled) setFailed(true);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
      if (created) URL.revokeObjectURL(created);
    };
  }, [
    item.id,
    item.data.driveId,
    item.data.storagePath,
    item.data.assetId,
    preview,
    cloud,
  ]);
  return (
    <div className={"photo-view " + className}>
      {preview ? (
        <div className="video-tile"><CirclePlay size={34} /><small>Video &middot; {video.toUpperCase()}</small></div>
      ) : url && video ? (
        failed ? <p className="video-fallback">This device cannot play the video. Tap Download below to open it in another player.</p> :
        <video controls playsInline src={url} aria-label={item.data.title || "Video"} onError={() => setFailed(true)} />
      ) : url ? (
        <img
          src={url}
          alt={alt ?? item.data.title ?? "Memory"}
          style={{ objectFit: fit }}
        />
      ) : (
        <div className="image-placeholder">
          {failed ? (
            <ImageIcon size={24} />
          ) : (
            <LoaderCircle className="spin" size={19} />
          )}
          <small>{failed ? "File unavailable" : video ? "Loading video..." : "Loading photo"}</small>
        </div>
      )}
    </div>
  );
}
export function ShareActions({
  title,
  shareUrl,
  toast,
  download,
}: {
  title: string;
  shareUrl: string;
  toast: (s: string) => void;
  download?: () => Promise<void>;
}) {
  const email = () => {
    window.location.href =
      "mailto:?subject=" +
      encodeURIComponent("A little something from adiosciaociao") +
      "&body=" +
      encodeURIComponent("Open this in our private space: " + shareUrl);
  };
  return (
    <div className="action-row">
      <Button variant="secondary" onClick={email}>
        <Mail size={16} /> Email
      </Button>
      <Button
        variant="secondary"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(shareUrl);
            toast("Link copied");
          } catch {
            toast("Could not copy. Copy the link from your address bar.");
          }
        }}
      >
        <Link size={16} /> Copy link
      </Button>
      {download && (
        <Button
          variant="secondary"
          onClick={() => void download().catch((e) => toast(e.message))}
        >
          <Download size={16} /> Download
        </Button>
      )}
    </div>
  );
}
export function photoDownload(item: Item, cloud: boolean) {
  return async () => {
    const blob = await photoBlob(item, cloud);
    if (!blob) throw Error("Photo unavailable.");
    downloadBlob(
      blob,
      (item.data.title || "memory").replace(/[^a-zA-Z0-9_-]+/g, "-") + "." + (videoExtension(item.data.mime) || "jpg"),
    );
  };
}

export function Portrait({ name, avatar }: { name?: string; avatar?: string | null }) {
  return avatar?.startsWith("data:image/jpeg;base64,") ? (
    <img className="profile-photo" src={avatar} alt={name || "Profile photo"} />
  ) : (
    <>{name?.charAt(0).toUpperCase() || "?"}</>
  );
}
