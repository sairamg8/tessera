package com.tessera.flow;

import android.Manifest;
import android.app.Activity;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.media.MediaMetadataRetriever;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.provider.OpenableColumns;
import android.util.Base64;
import android.webkit.MimeTypeMap;

import androidx.core.content.ContextCompat;
import androidx.core.content.FileProvider;

import com.getcapacitor.JSObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.UUID;

final class NativeMediaStorage {
    static final String DEFAULT_FOLDER_NAME = "TesseraMedia";
    private static final int THUMB_MAX_DIM = 240;

    private final Context context;

    NativeMediaStorage(Context context) {
        this.context = context.getApplicationContext();
    }

    static String sanitizeFolderName(String raw) {
        if (raw == null) return DEFAULT_FOLDER_NAME;
        String cleaned = raw.trim().replaceAll("[^a-zA-Z0-9_-]", "");
        if (cleaned.length() > 48) {
            cleaned = cleaned.substring(0, 48);
        }
        return cleaned.isEmpty() ? DEFAULT_FOLDER_NAME : cleaned;
    }

    static String sanitizeFileName(String raw, String fallback) {
        String safeFallback = (fallback == null || fallback.trim().isEmpty()) ? "attachment.bin" : fallback.trim();
        if (raw == null) return safeFallback;
        String base = raw.trim();
        int slash = Math.max(base.lastIndexOf('/'), base.lastIndexOf('\\'));
        if (slash >= 0 && slash + 1 < base.length()) {
            base = base.substring(slash + 1);
        }
        base = base.replaceAll("[^a-zA-Z0-9._-]", "_");
        while (base.startsWith(".")) {
            base = base.substring(1);
        }
        if (base.length() > 96) {
            int dot = base.lastIndexOf('.');
            String ext = dot > 0 ? base.substring(dot) : "";
            String stem = dot > 0 ? base.substring(0, dot) : base;
            int maxStem = Math.max(12, 96 - ext.length());
            if (stem.length() > maxStem) {
                stem = stem.substring(0, maxStem);
            }
            base = stem + ext;
        }
        return base.isEmpty() ? safeFallback : base;
    }

    static String buildMediaFileName(String mode, long epochMs) {
        String stamp = new SimpleDateFormat("yyyyMMdd_HHmmss", Locale.US).format(new Date(epochMs));
        String suffix = UUID.randomUUID().toString().replace("-", "").substring(0, 4).toLowerCase(Locale.US);
        if ("video".equalsIgnoreCase(mode)) {
            return "VID_" + stamp + "_" + suffix + ".mp4";
        }
        return "IMG_" + stamp + "_" + suffix + ".jpg";
    }

    File getVaultRoot() {
        File ext = context.getExternalFilesDir(null);
        if (ext != null) return ext;
        return context.getFilesDir();
    }

    File resolveMediaDir(String folderName) {
        String safeFolder = sanitizeFolderName(folderName);
        File dir = new File(getVaultRoot(), safeFolder);
        if (!dir.exists()) {
            //noinspection ResultOfMethodCallIgnored
            dir.mkdirs();
        }
        return dir;
    }

    boolean ensureNoMediaFile(File dir, boolean hideFromGallery) {
        if (dir == null) return false;
        if (!dir.exists()) {
            //noinspection ResultOfMethodCallIgnored
            dir.mkdirs();
        }
        File noMedia = new File(dir, ".nomedia");
        if (hideFromGallery) {
            if (!noMedia.exists()) {
                try {
                    //noinspection ResultOfMethodCallIgnored
                    noMedia.createNewFile();
                } catch (IOException ignored) {
                }
            }
        } else if (noMedia.exists()) {
            //noinspection ResultOfMethodCallIgnored
            noMedia.delete();
        }
        return noMedia.exists();
    }

    JSObject getStorageInfo(String folderName, boolean hideFromGallery) {
        String safeFolder = sanitizeFolderName(folderName);
        File dir = resolveMediaDir(safeFolder);
        boolean noMediaPresent = ensureNoMediaFile(dir, hideFromGallery);

        int fileCount = 0;
        long totalBytes = 0L;
        File[] children = dir.listFiles();
        if (children != null) {
            for (File child : children) {
                if (child != null && child.isFile() && !child.getName().startsWith(".")) {
                    fileCount++;
                    totalBytes += Math.max(0L, child.length());
                }
            }
        }

        JSObject out = new JSObject();
        out.put("path", dir.getAbsolutePath());
        out.put("displayPath", "Android/data/" + context.getPackageName() + "/files/" + safeFolder);
        out.put("folderName", safeFolder);
        out.put("hideFromGallery", hideFromGallery);
        out.put("noMediaPresent", noMediaPresent);
        out.put("fileCount", fileCount);
        out.put("totalBytes", totalBytes);
        return out;
    }

    File createCaptureTargetFile(String mode, String folderName, boolean hideFromGallery) {
        File dir = resolveMediaDir(folderName);
        ensureNoMediaFile(dir, hideFromGallery);
        String fileName = buildMediaFileName(mode, System.currentTimeMillis());
        return ensureUniqueFile(dir, fileName);
    }

    Uri getFileProviderUri(File file) {
        return FileProvider.getUriForFile(
            context,
            context.getPackageName() + ".fileprovider",
            file
        );
    }

    void publishToGalleryIfRequested(File sourceFile, String mimeType, String folderName) {
        if (sourceFile == null || !sourceFile.exists() || sourceFile.length() <= 0) return;
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
            if (ContextCompat.checkSelfPermission(context, Manifest.permission.WRITE_EXTERNAL_STORAGE)
                != PackageManager.PERMISSION_GRANTED) {
                return;
            }
        }
        String safeFolder = sanitizeFolderName(folderName);
        boolean isVideo = mimeType != null && mimeType.startsWith("video/");
        ContentResolver resolver = context.getContentResolver();
        ContentValues values = new ContentValues();

        Uri collection;
        if (isVideo) {
            values.put(MediaStore.Video.Media.DISPLAY_NAME, sourceFile.getName());
            values.put(MediaStore.Video.Media.MIME_TYPE, mimeType != null ? mimeType : "video/mp4");
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                values.put(MediaStore.Video.Media.RELATIVE_PATH, Environment.DIRECTORY_MOVIES + "/" + safeFolder);
                values.put(MediaStore.Video.Media.IS_PENDING, 1);
            }
            collection = MediaStore.Video.Media.EXTERNAL_CONTENT_URI;
        } else {
            values.put(MediaStore.Images.Media.DISPLAY_NAME, sourceFile.getName());
            values.put(MediaStore.Images.Media.MIME_TYPE, mimeType != null ? mimeType : "image/jpeg");
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                values.put(MediaStore.Images.Media.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + "/" + safeFolder);
                values.put(MediaStore.Images.Media.IS_PENDING, 1);
            }
            collection = MediaStore.Images.Media.EXTERNAL_CONTENT_URI;
        }

        Uri uri = null;
        try {
            uri = resolver.insert(collection, values);
            if (uri == null) return;
            boolean wrote = writeUriFromFile(resolver, uri, sourceFile);
            if (!wrote) {
                resolver.delete(uri, null, null);
                return;
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                ContentValues done = new ContentValues();
                done.put(isVideo ? MediaStore.Video.Media.IS_PENDING : MediaStore.Images.Media.IS_PENDING, 0);
                resolver.update(uri, done, null, null);
            }
        } catch (Exception ignored) {
            if (uri != null) {
                try {
                    resolver.delete(uri, null, null);
                } catch (Exception ignoredDelete) {
                }
            }
        }
    }

    private boolean writeUriFromFile(ContentResolver resolver, Uri uri, File sourceFile) {
        if (uri == null) return false;
        try (InputStream in = new FileInputStream(sourceFile);
             OutputStream out = resolver.openOutputStream(uri)) {
            if (out == null) return false;
            copyStreams(in, out);
            return true;
        } catch (Exception ignored) {
            return false;
        }
    }

    String createThumbnailDataUrl(File file, String mimeType) {
        if (file == null || !file.exists() || file.length() <= 0 || mimeType == null) return null;
        try {
            Bitmap bitmap = null;
            if (mimeType.startsWith("image/")) {
                BitmapFactory.Options bounds = new BitmapFactory.Options();
                bounds.inJustDecodeBounds = true;
                BitmapFactory.decodeFile(file.getAbsolutePath(), bounds);
                int sampleSize = 1;
                int maxDim = Math.max(bounds.outWidth, bounds.outHeight);
                while (maxDim / sampleSize > THUMB_MAX_DIM * 2) {
                    sampleSize *= 2;
                }
                BitmapFactory.Options opts = new BitmapFactory.Options();
                opts.inSampleSize = sampleSize;
                bitmap = BitmapFactory.decodeFile(file.getAbsolutePath(), opts);
            } else if (mimeType.startsWith("video/")) {
                MediaMetadataRetriever retriever = new MediaMetadataRetriever();
                try {
                    retriever.setDataSource(file.getAbsolutePath());
                    bitmap = retriever.getFrameAtTime(0L, MediaMetadataRetriever.OPTION_CLOSEST_SYNC);
                } finally {
                    try {
                        retriever.release();
                    } catch (IOException ignored) {
                    }
                }
            }
            if (bitmap == null) return null;
            Bitmap scaled = scaleBitmapDown(bitmap, THUMB_MAX_DIM);
            if (scaled != bitmap) {
                bitmap.recycle();
            }
            ByteArrayOutputStream baos = new ByteArrayOutputStream();
            scaled.compress(Bitmap.CompressFormat.JPEG, 70, baos);
            scaled.recycle();
            return "data:image/jpeg;base64," + Base64.encodeToString(baos.toByteArray(), Base64.NO_WRAP);
        } catch (Exception ignored) {
            return null;
        }
    }

    private Bitmap scaleBitmapDown(Bitmap src, int maxDim) {
        int w = src.getWidth();
        int h = src.getHeight();
        if (w <= maxDim && h <= maxDim) return src;
        float ratio = Math.min((float) maxDim / Math.max(1, w), (float) maxDim / Math.max(1, h));
        int targetW = Math.max(1, Math.round(w * ratio));
        int targetH = Math.max(1, Math.round(h * ratio));
        return Bitmap.createScaledBitmap(src, targetW, targetH, true);
    }

    JSObject copyContentUriToDedicatedFolder(Uri sourceUri, String folderName, boolean hideFromGallery) throws IOException {
        if (sourceUri == null) return null;
        File dir = resolveMediaDir(folderName);
        ensureNoMediaFile(dir, hideFromGallery);

        String displayName = queryDisplayName(sourceUri);
        String mimeType = resolveMimeType(sourceUri, displayName);
        String fallbackExt = MimeTypeMap.getSingleton().getExtensionFromMimeType(mimeType);
        String fallbackName = "file_" + System.currentTimeMillis() + (fallbackExt != null ? "." + fallbackExt : "");
        String safeName = sanitizeFileName(displayName, fallbackName);
        if (!safeName.contains(".") && fallbackExt != null && !fallbackExt.isEmpty()) {
            safeName = safeName + "." + fallbackExt;
        }

        File target = ensureUniqueFile(dir, safeName);
        try (InputStream in = context.getContentResolver().openInputStream(sourceUri);
             OutputStream out = new FileOutputStream(target)) {
            if (in == null) {
                throw new IOException("Unable to read selected file");
            }
            copyStreams(in, out);
        } catch (IOException e) {
            //noinspection ResultOfMethodCallIgnored
            target.delete();
            throw e;
        }

        String thumb = createThumbnailDataUrl(target, mimeType);
        JSObject obj = new JSObject();
        obj.put("name", target.getName());
        obj.put("size", target.length());
        obj.put("type", mimeType);
        obj.put("localPath", target.getAbsolutePath());
        obj.put("thumbnailDataUrl", thumb);
        obj.put("source", "file");
        return obj;
    }

    boolean isInsideManagedStorage(File file) {
        if (file == null) return false;
        try {
            String candidate = file.getCanonicalPath();
            File extRoot = context.getExternalFilesDir(null);
            if (extRoot != null) {
                String rootPath = extRoot.getCanonicalPath();
                if (candidate.equals(rootPath) || candidate.startsWith(rootPath + File.separator)) {
                    return true;
                }
            }
            File intRoot = context.getFilesDir();
            if (intRoot != null) {
                String intPath = intRoot.getCanonicalPath();
                if (candidate.equals(intPath) || candidate.startsWith(intPath + File.separator)) {
                    return true;
                }
            }
        } catch (IOException ignored) {
        }
        return false;
    }

    boolean deleteManagedMediaFile(String localPath) {
        if (localPath == null || localPath.trim().isEmpty()) return false;
        File file = new File(localPath);
        if (!isInsideManagedStorage(file) || !file.isFile()) return false;
        return file.delete();
    }

    void openLocalFileExternally(Activity activity, String localPath, String mimeType) throws Exception {
        if (localPath == null || localPath.trim().isEmpty()) {
            throw new IllegalArgumentException("Missing file path");
        }
        File file = new File(localPath);
        if (!isInsideManagedStorage(file) || !file.exists() || !file.isFile()) {
            throw new IOException("Media file not found in Tessera storage");
        }
        Uri uri = getFileProviderUri(file);
        String resolvedMime = (mimeType != null && !mimeType.trim().isEmpty())
            ? mimeType
            : resolveMimeTypeFromName(file.getName());
        Intent view = new Intent(Intent.ACTION_VIEW);
        view.setDataAndType(uri, resolvedMime);
        view.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
        MainActivity.suppressNextBubbleOnStop();
        try {
            if (activity != null) {
                activity.startActivity(view);
            } else {
                context.startActivity(view);
            }
        } catch (android.content.ActivityNotFoundException e) {
            throw new IllegalStateException("No app installed on this device can open " + resolvedMime);
        }
    }

    private File ensureUniqueFile(File dir, String fileName) {
        File candidate = new File(dir, fileName);
        if (!candidate.exists()) return candidate;
        int dot = fileName.lastIndexOf('.');
        String stem = dot > 0 ? fileName.substring(0, dot) : fileName;
        String ext = dot > 0 ? fileName.substring(dot) : "";
        for (int i = 1; i < 1000; i++) {
            File next = new File(dir, stem + "_" + i + ext);
            if (!next.exists()) return next;
        }
        return new File(dir, stem + "_" + UUID.randomUUID().toString().substring(0, 6) + ext);
    }

    private String queryDisplayName(Uri uri) {
        try (Cursor cursor = context.getContentResolver().query(uri, new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) {
            if (cursor != null && cursor.moveToFirst()) {
                int idx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME);
                if (idx >= 0) {
                    String name = cursor.getString(idx);
                    if (name != null && !name.trim().isEmpty()) return name;
                }
            }
        } catch (Exception ignored) {
        }
        return uri.getLastPathSegment();
    }

    private String resolveMimeType(Uri uri, String displayName) {
        String mime = context.getContentResolver().getType(uri);
        if (mime != null && !mime.trim().isEmpty()) return mime;
        return resolveMimeTypeFromName(displayName);
    }

    private String resolveMimeTypeFromName(String name) {
        if (name != null) {
            int dot = name.lastIndexOf('.');
            if (dot >= 0 && dot + 1 < name.length()) {
                String ext = name.substring(dot + 1).toLowerCase(Locale.US);
                String guessed = MimeTypeMap.getSingleton().getMimeTypeFromExtension(ext);
                if (guessed != null && !guessed.trim().isEmpty()) return guessed;
            }
        }
        return "application/octet-stream";
    }

    private static void copyStreams(InputStream in, OutputStream out) throws IOException {
        byte[] buf = new byte[16384];
        int n;
        while ((n = in.read(buf)) != -1) {
            out.write(buf, 0, n);
        }
        out.flush();
    }
}
