import type { Attachment } from "@tessera/core";
import { copyTextToClipboard } from "../services/storage";
export function AttachmentPreviewModal({
  attachment,
  onClose
}: {
  attachment: Attachment | null;
  onClose: () => void;
}) {
  if (!attachment) return null;

  const mime = attachment.type || "";
  const isImage = Boolean(attachment.dataUrl && attachment.dataUrl.startsWith("data:image/") && mime.startsWith("image/"));
  const isPdf = Boolean(
    attachment.dataUrl &&
      attachment.dataUrl.startsWith("data:application/pdf;") &&
      (mime === "application/pdf" || /\.pdf$/i.test(attachment.name))
  );
  const isText = Boolean(
    attachment.dataUrl && (mime.startsWith("text/") || /\.(md|txt|json|js|ts|css|html|csv|log)$/i.test(attachment.name))
  );

  let decodedText: string | null = null;
  if (isText && attachment.dataUrl) {
    try {
      const b64 = attachment.dataUrl.split(",")[1] ?? "";
      decodedText = new TextDecoder().decode(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)));
    } catch {
      decodedText = null;
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" style={{ width: "min(680px, 100%)", maxHeight: "86vh" }} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <h3 style={{ margin: 0, fontFamily: "var(--font-display)" }}>{attachment.name}</h3>
          <button type="button" className="pill-btn" onClick={onClose}>Close</button>
        </div>

        <div style={{ flex: 1, overflow: "auto", maxHeight: "64vh", borderRadius: 10, background: "var(--surface-2)", padding: 10 }}>
          {!attachment.dataUrl ? (
            <p style={{ margin: 0, fontSize: 12.5, color: "var(--text-secondary)" }}>
              <strong>{attachment.name}</strong> ({Math.round(attachment.size / 1024)} KB) exceeds the 1.5 MB browser
              localStorage preview quota and is stored as a metadata reference.
            </p>
          ) : isImage ? (
            <img src={attachment.dataUrl} alt={attachment.name} style={{ maxWidth: "100%", borderRadius: 8, display: "block", margin: "0 auto" }} />
          ) : isPdf ? (
            <iframe src={attachment.dataUrl} title={attachment.name} style={{ width: "100%", height: "58vh", border: "none", borderRadius: 8 }} />
          ) : decodedText !== null ? (
            <pre style={{ margin: 0, fontFamily: "var(--font-mono)", fontSize: 12, whiteSpace: "pre-wrap" }}>{decodedText}</pre>
          ) : (
            <p style={{ margin: 0, fontSize: 12.5, color: "var(--text-secondary)" }}>
              Ready for local download ({mime || "binary file"}).
            </p>
          )}
        </div>

        {attachment.dataUrl && (
          <div style={{ display: "flex", justifyContent: "flex-end" }}>
            <a className="primary-btn" href={attachment.dataUrl} download={attachment.name} style={{ textDecoration: "none" }}>
              ↓ Download Attachment
            </a>
          </div>
        )}
      </div>
    </div>
  );
}
