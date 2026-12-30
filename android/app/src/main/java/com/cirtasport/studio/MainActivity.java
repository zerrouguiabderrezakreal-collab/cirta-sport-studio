package com.cirtasport.studio;

import android.Manifest;
import android.annotation.SuppressLint;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.widget.Toast;

import androidx.activity.OnBackPressedCallback;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import androidx.webkit.WebViewAssetLoader;
import androidx.webkit.WebViewClientCompat;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

public class MainActivity extends AppCompatActivity {

    private static final int PERM_REQUEST_CODE = 1001;
    private static final String APP_URL = "https://appassets.androidplatform.net/assets/index.html";

    private WebView webView;
    private WebViewAssetLoader assetLoader;
    private PermissionRequest pendingWebPermission;
    private ValueCallback<Uri[]> fileChooserCallback;
    private long lastBackPressMs = 0L;

    private final Map<String, PendingExport> pendingExports = new ConcurrentHashMap<>();

    private static class PendingExport {
        final String filename;
        final String mimeType;
        final File tempFile;
        FileOutputStream out;

        PendingExport(String filename, String mimeType, File tempFile) throws IOException {
            this.filename = filename;
            this.mimeType = mimeType;
            this.tempFile = tempFile;
            this.out = new FileOutputStream(tempFile);
        }
    }

    private final ActivityResultLauncher<Intent> filePickerLauncher =
            registerForActivityResult(new ActivityResultContracts.StartActivityForResult(), result -> {
                if (fileChooserCallback == null) return;
                Uri[] results = null;
                if (result.getResultCode() == RESULT_OK && result.getData() != null) {
                    Intent data = result.getData();
                    if (data.getData() != null) {
                        results = new Uri[]{data.getData()};
                    } else if (data.getClipData() != null && data.getClipData().getItemCount() > 0) {
                        int count = data.getClipData().getItemCount();
                        results = new Uri[count];
                        for (int i = 0; i < count; i++) {
                            results[i] = data.getClipData().getItemAt(i).getUri();
                        }
                    }
                }
                fileChooserCallback.onReceiveValue(results);
                fileChooserCallback = null;
            });

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

        webView = new WebView(this);
        setContentView(webView);

        assetLoader = new WebViewAssetLoader.Builder()
                .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this))
                .build();

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setAllowFileAccess(true);
        settings.setAllowContentAccess(true);
        settings.setUseWideViewPort(true);
        settings.setLoadWithOverviewMode(true);
        settings.setBuiltInZoomControls(false);

        webView.addJavascriptInterface(new CirtaAndroidBridge(), "CirtaAndroid");

        webView.setWebViewClient(new WebViewClientCompat() {
            @Nullable
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                WebResourceResponse resp = assetLoader.shouldInterceptRequest(uri);
                if (resp != null && uri != null && uri.getPath() != null) {
                    String lower = uri.getPath().toLowerCase();
                    if (lower.endsWith(".mjs") || lower.endsWith(".js")) {
                        resp.setMimeType("application/javascript");
                    } else if (lower.endsWith(".wasm")) {
                        resp.setMimeType("application/wasm");
                    } else if (lower.endsWith(".tflite")) {
                        resp.setMimeType("application/octet-stream");
                    } else if (lower.endsWith(".ttf")) {
                        resp.setMimeType("font/ttf");
                    } else if (lower.endsWith(".css")) {
                        resp.setMimeType("text/css");
                    } else if (lower.endsWith(".html")) {
                        resp.setMimeType("text/html");
                    }
                }
                return resp;
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onPermissionRequest(final PermissionRequest request) {
                runOnUiThread(() -> {
                    if (hasCameraAndMicPermissions()) {
                        request.grant(request.getResources());
                    } else {
                        pendingWebPermission = request;
                        requestRuntimePermissions();
                    }
                });
            }

            @Override
            public boolean onShowFileChooser(
                    WebView webView,
                    ValueCallback<Uri[]> filePathCallback,
                    FileChooserParams fileChooserParams
            ) {
                if (fileChooserCallback != null) {
                    fileChooserCallback.onReceiveValue(null);
                }
                fileChooserCallback = filePathCallback;

                Intent intent = new Intent(Intent.ACTION_GET_CONTENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                String mime = "*/*";
                String[] acceptTypes = fileChooserParams != null ? fileChooserParams.getAcceptTypes() : null;
                if (acceptTypes != null && acceptTypes.length > 0 && acceptTypes[0] != null && !acceptTypes[0].isEmpty()) {
                    mime = acceptTypes[0];
                }
                intent.setType(mime);
                try {
                    filePickerLauncher.launch(Intent.createChooser(intent, "اختر ملفًا"));
                    return true;
                } catch (Exception e) {
                    fileChooserCallback = null;
                    Toast.makeText(MainActivity.this, "تعذّر فتح مدير الملفات", Toast.LENGTH_SHORT).show();
                    return false;
                }
            }
        });

        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                long now = System.currentTimeMillis();
                if (now - lastBackPressMs < 2000) {
                    finish();
                } else {
                    lastBackPressMs = now;
                    Toast.makeText(MainActivity.this, "اضغط مرة أخرى للخروج من CIRTA SPORT", Toast.LENGTH_SHORT).show();
                }
            }
        });

        requestRuntimePermissions();
        webView.loadUrl(APP_URL);
    }

    private boolean hasCameraAndMicPermissions() {
        return ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED
                && ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED;
    }

    private void requestRuntimePermissions() {
        List<String> needed = new ArrayList<>();
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) {
            needed.add(Manifest.permission.CAMERA);
        }
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            needed.add(Manifest.permission.RECORD_AUDIO);
        }
        if (Build.VERSION.SDK_INT <= Build.VERSION_CODES.P
                && ContextCompat.checkSelfPermission(this, Manifest.permission.WRITE_EXTERNAL_STORAGE) != PackageManager.PERMISSION_GRANTED) {
            needed.add(Manifest.permission.WRITE_EXTERNAL_STORAGE);
        }
        if (!needed.isEmpty()) {
            ActivityCompat.requestPermissions(this, needed.toArray(new String[0]), PERM_REQUEST_CODE);
        }
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, @NonNull String[] permissions, @NonNull int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == PERM_REQUEST_CODE && pendingWebPermission != null) {
            if (hasCameraAndMicPermissions()) {
                pendingWebPermission.grant(pendingWebPermission.getResources());
            } else {
                pendingWebPermission.deny();
            }
            pendingWebPermission = null;
        }
    }

    private class CirtaAndroidBridge {
        @JavascriptInterface
        public String beginFile(String filename, String mimeType) {
            try {
                String safeName = (filename == null || filename.trim().isEmpty())
                        ? "cirta_sport_export.mp4"
                        : filename.replaceAll("[^a-zA-Z0-9._-]", "_");
                String id = UUID.randomUUID().toString();
                File tmp = new File(getCacheDir(), "export_" + id + ".tmp");
                pendingExports.put(id, new PendingExport(safeName, mimeType, tmp));
                return id;
            } catch (Exception e) {
                return "";
            }
        }

        @JavascriptInterface
        public boolean appendChunk(String id, String base64Chunk) {
            PendingExport pe = pendingExports.get(id);
            if (pe == null || pe.out == null) return false;
            try {
                byte[] bytes = Base64.decode(base64Chunk, Base64.DEFAULT);
                pe.out.write(bytes);
                return true;
            } catch (Exception e) {
                return false;
            }
        }

        @JavascriptInterface
        public boolean finishFile(String id) {
            PendingExport pe = pendingExports.remove(id);
            if (pe == null) return false;
            try {
                if (pe.out != null) {
                    pe.out.flush();
                    pe.out.close();
                    pe.out = null;
                }
                boolean saved = saveTempFileToDownloads(pe.tempFile, pe.filename, pe.mimeType);
                if (saved) {
                    runOnUiThread(() -> Toast.makeText(
                            MainActivity.this,
                            "✅ تم الحفظ في Downloads/CirtaSport/" + pe.filename,
                            Toast.LENGTH_LONG
                    ).show());
                }
                return saved;
            } catch (Exception e) {
                return false;
            } finally {
                if (pe.tempFile.exists()) {
                    //noinspection ResultOfMethodCallIgnored
                    pe.tempFile.delete();
                }
            }
        }
    }

    private boolean saveTempFileToDownloads(File srcFile, String filename, String mimeType) throws IOException {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            ContentValues values = new ContentValues();
            values.put(MediaStore.Downloads.DISPLAY_NAME, filename);
            values.put(MediaStore.Downloads.MIME_TYPE, mimeType != null ? mimeType : "application/octet-stream");
            values.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/CirtaSport");
            values.put(MediaStore.Downloads.IS_PENDING, 1);

            ContentResolver resolver = getContentResolver();
            Uri uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
            if (uri == null) return false;

            try (OutputStream os = resolver.openOutputStream(uri);
                 FileInputStream is = new FileInputStream(srcFile)) {
                if (os == null) return false;
                byte[] buf = new byte[65536];
                int read;
                while ((read = is.read(buf)) != -1) {
                    os.write(buf, 0, read);
                }
                os.flush();
            }
            values.clear();
            values.put(MediaStore.Downloads.IS_PENDING, 0);
            resolver.update(uri, values, null, null);
            return true;
        } else {
            File dir = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS), "CirtaSport");
            if (!dir.exists()) {
                //noinspection ResultOfMethodCallIgnored
                dir.mkdirs();
            }
            File dst = new File(dir, filename);
            try (FileOutputStream os = new FileOutputStream(dst);
                 FileInputStream is = new FileInputStream(srcFile)) {
                byte[] buf = new byte[65536];
                int read;
                while ((read = is.read(buf)) != -1) {
                    os.write(buf, 0, read);
                }
                os.flush();
            }
            return true;
        }
    }

    @Override
    protected void onDestroy() {
        for (PendingExport pe : pendingExports.values()) {
            try {
                if (pe.out != null) pe.out.close();
            } catch (IOException ignored) {}
            if (pe.tempFile.exists()) {
                //noinspection ResultOfMethodCallIgnored
                pe.tempFile.delete();
            }
        }
        pendingExports.clear();
        if (webView != null) {
            webView.destroy();
        }
        super.onDestroy();
    }
}
