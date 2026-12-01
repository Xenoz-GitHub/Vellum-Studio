package ph.vellum.studio;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ContentValues;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.URLUtil;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;

/**
 * Vellum Studio for Android: a lightweight native shell around the Vellum Studio
 * web app. It adds file uploads, saving exports to Downloads, back-button
 * navigation and a first-run screen for choosing the server address.
 */
public class MainActivity extends Activity {

    private static final int FILE_CHOOSER_REQUEST = 4101;
    private static final String PREFS = "vellum";
    private static final String KEY_URL = "server_url";
    private static final String SETUP_URL = "file:///android_asset/setup.html";

    /** File types the app will save to Downloads (never executables such as .apk). */
    private static final Set<String> SAVABLE_EXTENSIONS = new HashSet<>(Arrays.asList(
            "pptx", "pdf", "png", "jpg", "jpeg", "webp", "svg", "json", "txt", "zip"));
    private static final long MAX_SAVE_BYTES = 80L * 1024 * 1024;

    private WebView webView;
    private ValueCallback<Uri[]> pendingFileCallback;
    private volatile String serverOrigin = "";
    /** URL of the page currently shown in the main frame (bridges check it). */
    private volatile String currentPageUrl = "";

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        webView = new WebView(this);
        webView.setLayoutParams(new ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        setContentView(webView);

        WebSettings s = webView.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setLoadWithOverviewMode(true);
        s.setUseWideViewPort(true);
        s.setBuiltInZoomControls(false);
        s.setMediaPlaybackRequiresUserGesture(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(true);
        s.setUserAgentString(s.getUserAgentString() + " VellumStudioAndroid/" + BuildConfig.VERSION_NAME);

        CookieManager.getInstance().setAcceptCookie(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(webView, true);

        webView.addJavascriptInterface(new SetupBridge(), "VellumSetup");
        webView.addJavascriptInterface(new DownloadBridge(), "VellumDownloads");
        webView.setWebViewClient(new VellumWebViewClient());
        webView.setWebChromeClient(new VellumChromeClient());
        webView.setDownloadListener((url, userAgent, contentDisposition, mimeType, contentLength) ->
                handleDownload(url, contentDisposition, mimeType));

        if (savedInstanceState != null) {
            webView.restoreState(savedInstanceState);
        } else {
            openStartPage();
        }
    }

    private String configuredUrl() {
        SharedPreferences prefs = getSharedPreferences(PREFS, MODE_PRIVATE);
        String saved = prefs.getString(KEY_URL, "");
        if (saved != null && !saved.isEmpty()) return saved;
        return BuildConfig.START_URL == null ? "" : BuildConfig.START_URL.trim();
    }

    private void openStartPage() {
        String url = configuredUrl();
        if (url.isEmpty()) {
            webView.loadUrl(SETUP_URL);
            return;
        }
        serverOrigin = originOf(url);
        String start = url.endsWith("/") ? url + "dashboard" : url + "/dashboard";
        webView.loadUrl(start);
    }

    private static String originOf(String url) {
        Uri u = Uri.parse(url);
        if (u.getScheme() == null || u.getHost() == null) return "";
        int port = u.getPort();
        return u.getScheme() + "://" + u.getHost() + (port > 0 ? ":" + port : "");
    }

    private boolean isInternal(Uri uri) {
        if (uri == null) return false;
        String url = uri.toString();
        if (url.startsWith(SETUP_URL)) return true;
        String scheme = uri.getScheme();
        if ("blob".equals(scheme) || "about".equals(scheme)) return true;
        return !serverOrigin.isEmpty() && originOf(url).equalsIgnoreCase(serverOrigin);
    }

    private boolean onSetupPage() {
        return currentPageUrl.startsWith(SETUP_URL);
    }

    private boolean onAppPage() {
        return !serverOrigin.isEmpty() && originOf(currentPageUrl).equalsIgnoreCase(serverOrigin);
    }

    private static String extensionOf(String fileName) {
        int dot = fileName.lastIndexOf('.');
        return dot < 0 ? "" : fileName.substring(dot + 1).toLowerCase(Locale.ROOT);
    }

    private void openExternally(Uri uri) {
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, uri));
        } catch (ActivityNotFoundException ignored) {
            Toast.makeText(this, uri.toString(), Toast.LENGTH_SHORT).show();
        }
    }

    // ---------------------------------------------------------------- downloads

    private void handleDownload(String url, String contentDisposition, String mimeType) {
        String fileName = URLUtil.guessFileName(url, contentDisposition, mimeType);
        if (url.startsWith("blob:")) {
            // Exports are generated in the page as blobs: read them back as base64.
            // Every value is inserted as a JSON string literal, never as raw script.
            String qUrl = JSONObject.quote(url);
            String qMime = JSONObject.quote(mimeType == null ? "" : mimeType);
            String qName = JSONObject.quote(fileName == null ? "" : fileName);
            String js = "(async function(){try{var u=" + qUrl + ";var r=await fetch(u);"
                    + "var b=await r.blob();var fr=new FileReader();"
                    + "var a=Array.prototype.find.call(document.querySelectorAll('a[download]'),function(x){return x.href===u;});"
                    + "fr.onloadend=function(){VellumDownloads.save(fr.result,b.type||" + qMime + ",(a&&a.download)||" + qName + ");};"
                    + "fr.readAsDataURL(b);}catch(e){VellumDownloads.failed();}})();";
            webView.evaluateJavascript(js, null);
        } else if (url.startsWith("data:")) {
            saveDataUrl(url, mimeType, fileName);
        } else {
            openExternally(Uri.parse(url));
        }
    }

    private void saveDataUrl(String dataUrl, String mimeType, String fileName) {
        try {
            if (dataUrl == null || !dataUrl.startsWith("data:")) throw new IllegalArgumentException("Not a data URL");
            int comma = dataUrl.indexOf(',');
            if (comma < 0 || !dataUrl.substring(0, comma).endsWith(";base64")) throw new IllegalArgumentException("Not base64");
            if ((long) (dataUrl.length() - comma) * 3 / 4 > MAX_SAVE_BYTES) throw new IllegalArgumentException("Too large");
            String safeName = fileName == null || fileName.isEmpty() ? "vellum-export" : fileName.replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]", "_");
            if (safeName.length() > 120) safeName = safeName.substring(safeName.length() - 120);
            if (!SAVABLE_EXTENSIONS.contains(extensionOf(safeName))) {
                throw new IllegalArgumentException("Blocked file type");
            }
            byte[] bytes = Base64.decode(dataUrl.substring(comma + 1), Base64.DEFAULT);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                ContentValues values = new ContentValues();
                values.put(MediaStore.Downloads.DISPLAY_NAME, safeName);
                values.put(MediaStore.Downloads.MIME_TYPE, mimeType == null ? "application/octet-stream" : mimeType);
                values.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/Vellum Studio");
                Uri target = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                if (target == null) throw new IllegalStateException("No download target");
                try (OutputStream os = getContentResolver().openOutputStream(target)) {
                    if (os == null) throw new IllegalStateException("No output stream");
                    os.write(bytes);
                }
            } else {
                File dir = getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
                if (dir == null) throw new IllegalStateException("No storage");
                try (FileOutputStream fos = new FileOutputStream(new File(dir, safeName))) {
                    fos.write(bytes);
                }
            }
            final String savedName = safeName;
            runOnUiThread(() -> Toast.makeText(this, getString(R.string.saved_to_downloads, savedName), Toast.LENGTH_LONG).show());
        } catch (Exception e) {
            runOnUiThread(() -> Toast.makeText(this, R.string.save_failed, Toast.LENGTH_LONG).show());
        }
    }

    /** Only pages from the configured Vellum server may save files. */
    private class DownloadBridge {
        @JavascriptInterface
        public void save(String dataUrl, String mimeType, String fileName) {
            if (!onAppPage()) return;
            saveDataUrl(dataUrl, mimeType, fileName);
        }

        @JavascriptInterface
        public void failed() {
            if (!onAppPage()) return;
            runOnUiThread(() -> Toast.makeText(MainActivity.this, R.string.save_failed, Toast.LENGTH_LONG).show());
        }
    }

    // ---------------------------------------------------------------- first-run setup

    /** Only the bundled setup screen may read or change the server address. */
    private class SetupBridge {
        @JavascriptInterface
        public String currentUrl() {
            return onSetupPage() ? configuredUrl() : "";
        }

        @JavascriptInterface
        public void saveUrl(String url) {
            if (!onSetupPage()) return;
            String clean = url == null ? "" : url.trim();
            if (!clean.isEmpty() && !clean.startsWith("http://") && !clean.startsWith("https://")) {
                clean = "https://" + clean;
            }
            while (clean.endsWith("/")) clean = clean.substring(0, clean.length() - 1);
            Uri parsed = Uri.parse(clean);
            if (!clean.isEmpty() && (parsed.getHost() == null || parsed.getHost().isEmpty()
                    || parsed.getUserInfo() != null || originOf(clean).isEmpty())) {
                runOnUiThread(() -> Toast.makeText(MainActivity.this, R.string.save_failed, Toast.LENGTH_SHORT).show());
                return;
            }
            getSharedPreferences(PREFS, MODE_PRIVATE).edit().putString(KEY_URL, clean).apply();
            runOnUiThread(MainActivity.this::openStartPage);
        }
    }

    // ---------------------------------------------------------------- clients

    private class VellumWebViewClient extends WebViewClient {
        @Override
        public void onPageStarted(WebView view, String url, android.graphics.Bitmap favicon) {
            currentPageUrl = url == null ? "" : url;
            super.onPageStarted(view, url, favicon);
        }

        @Override
        public void doUpdateVisitedHistory(WebView view, String url, boolean isReload) {
            // Single-page-app navigation (pushState) on the same page.
            currentPageUrl = url == null ? "" : url;
            super.doUpdateVisitedHistory(view, url, isReload);
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            Uri uri = request.getUrl();
            if (isInternal(uri)) return false;
            openExternally(uri);
            return true;
        }

        @Override
        public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
            if (request.isForMainFrame() && !SETUP_URL.equals(request.getUrl().toString())) {
                view.loadUrl(SETUP_URL + "?offline=1");
            }
        }
    }

    private class VellumChromeClient extends WebChromeClient {
        @Override
        public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
            if (pendingFileCallback != null) pendingFileCallback.onReceiveValue(null);
            pendingFileCallback = callback;
            Intent intent = params.createIntent();
            if (params.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE) {
                intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
            }
            try {
                startActivityForResult(Intent.createChooser(intent, getString(R.string.choose_file)), FILE_CHOOSER_REQUEST);
            } catch (ActivityNotFoundException e) {
                pendingFileCallback = null;
                return false;
            }
            return true;
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        if (requestCode == FILE_CHOOSER_REQUEST && pendingFileCallback != null) {
            Uri[] result = null;
            if (resultCode == RESULT_OK && data != null) {
                if (data.getClipData() != null) {
                    int n = data.getClipData().getItemCount();
                    result = new Uri[n];
                    for (int i = 0; i < n; i++) result[i] = data.getClipData().getItemAt(i).getUri();
                } else if (data.getData() != null) {
                    result = new Uri[]{data.getData()};
                }
            }
            pendingFileCallback.onReceiveValue(result);
            pendingFileCallback = null;
            return;
        }
        super.onActivityResult(requestCode, resultCode, data);
    }

    @Override
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
        } else {
            super.onBackPressed();
        }
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        if (webView != null) webView.saveState(outState);
    }

    @Override
    protected void onPause() {
        super.onPause();
        CookieManager.getInstance().flush();
        if (webView != null) webView.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (webView != null) webView.onResume();
    }

    @Override
    protected void onDestroy() {
        if (webView != null) {
            webView.setVisibility(View.GONE);
            webView.destroy();
        }
        super.onDestroy();
    }
}
