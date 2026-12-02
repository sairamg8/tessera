package com.tessera.flow;

import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;

import androidx.core.content.FileProvider;

import com.getcapacitor.JSObject;
import com.getcapacitor.PluginCall;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.Executor;

final class NativeBackupExporter {
    private final Context context;
    private final Executor executor;

    NativeBackupExporter(Context context, Executor executor) {
        this.context = context.getApplicationContext();
        this.executor = executor;
    }

    void save(PluginCall call) {
        String filename = call.getString("filename", "tessera-flow-backup.json");
        String content = call.getString("content", "");
        if (filename == null || filename.trim().isEmpty()) filename = "tessera-flow-backup.json";
        if (content == null) content = "";
        final String safeName = filename.replaceAll("[^a-zA-Z0-9._-]", "_");
        final byte[] bytes = content.getBytes(StandardCharsets.UTF_8);

        executor.execute(() -> {
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    saveToDownloads(call, safeName, bytes);
                } else {
                    saveAndShare(call, safeName, bytes);
                }
            } catch (Exception e) {
                call.reject(e.getMessage() != null ? e.getMessage() : "Backup export failed");
            }
        });
    }

    private void saveToDownloads(PluginCall call, String filename, byte[] bytes) throws Exception {
        ContentValues values = new ContentValues();
        values.put(MediaStore.Downloads.DISPLAY_NAME, filename);
        values.put(MediaStore.Downloads.MIME_TYPE, "application/json");
        values.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
        Uri uri = context.getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
        if (uri == null) {
            call.reject("Could not create Downloads entry");
            return;
        }
        try (OutputStream stream = context.getContentResolver().openOutputStream(uri)) {
            if (stream == null) {
                call.reject("Could not open Downloads stream");
                return;
            }
            stream.write(bytes);
        }
        JSObject out = new JSObject();
        out.put("ok", true);
        out.put("location", "Downloads/" + filename);
        call.resolve(out);
    }

    private void saveAndShare(PluginCall call, String filename, byte[] bytes) throws Exception {
        File outputDirectory = context.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
        if (outputDirectory == null) outputDirectory = context.getFilesDir();
        if (!outputDirectory.exists()) outputDirectory.mkdirs();
        File outputFile = new File(outputDirectory, filename);
        try (FileOutputStream stream = new FileOutputStream(outputFile)) {
            stream.write(bytes);
        }
        Uri uri = FileProvider.getUriForFile(
            context,
            context.getPackageName() + ".fileprovider",
            outputFile
        );
        Intent share = new Intent(Intent.ACTION_SEND);
        share.setType("application/json");
        share.putExtra(Intent.EXTRA_STREAM, uri);
        share.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
        Intent chooser = Intent.createChooser(share, "Save Tessera Backup");
        chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        context.startActivity(chooser);
        JSObject out = new JSObject();
        out.put("ok", true);
        out.put("location", outputFile.getAbsolutePath());
        call.resolve(out);
    }
}
