package com.jieshou.family;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.Intent;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.webkit.CookieManager;
import android.webkit.DownloadListener;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

import java.io.File;
import java.io.FileOutputStream;
import java.nio.charset.StandardCharsets;

/**
 * 接手 · 安卓离线壳。
 * 页面资源打在 APK 的 assets/www 里（即 prototype/ 前端），
 * 以 index.html?local=1 启动：免登录、不联网、数据只保存在本机 WebView 存储中。
 */
public class MainActivity extends Activity {

    private static final String START_URL = "file:///android_asset/www/index.html?local=1";
    private static final String ASSET_WWW = "file:///android_asset/www/";
    private static final int REQ_FILE = 1001;
    private static final int PAPER = 0xFAF7F1;

    private WebView webView;
    private View loadingView;
    private LinearLayout errorView;
    private ValueCallback<Uri[]> filePathCallback;
    private boolean pageLoadedOnce = false;

    private int dp(int v) {
        return Math.round(v * getResources().getDisplayMetrics().density);
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setupWindow();

        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(PAPER);

        webView = new WebView(this);
        webView.setBackgroundColor(PAPER);
        root.addView(webView, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        loadingView = buildLoadingView();
        root.addView(loadingView, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        errorView = buildErrorView();
        errorView.setVisibility(View.GONE);
        root.addView(errorView, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        setContentView(root);
        configureWebView();
        webView.loadUrl(START_URL);
    }

    private void setupWindow() {
        Window w = getWindow();
        if (Build.VERSION.SDK_INT >= 21) {
            w.setStatusBarColor(0xFFFAF7F1);
            w.setNavigationBarColor(0xFFFAF7F1);
        }
        int flags = 0;
        if (Build.VERSION.SDK_INT >= 23) flags |= View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
        if (Build.VERSION.SDK_INT >= 26) flags |= View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
        if (flags != 0) w.getDecorView().setSystemUiVisibility(flags);
    }

    private View buildLoadingView() {
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setGravity(Gravity.CENTER);
        box.setBackgroundColor(PAPER);
        box.setClickable(true);

        ImageView logo = new ImageView(this);
        logo.setImageResource(R.drawable.ic_launcher);
        LinearLayout.LayoutParams lpLogo = new LinearLayout.LayoutParams(dp(78), dp(78));
        lpLogo.bottomMargin = dp(14);
        box.addView(logo, lpLogo);

        TextView name = new TextView(this);
        name.setText("接手");
        name.setTextColor(0xFF3E3328);
        name.setTextSize(24f);
        name.setTypeface(Typeface.create("serif", Typeface.BOLD));
        name.setLetterSpacing(0.12f);
        name.setGravity(Gravity.CENTER);
        box.addView(name);

        TextView sub = new TextView(this);
        sub.setText("本机离线版 · 正在打开…");
        sub.setTextColor(0xFF8F8374);
        sub.setTextSize(12f);
        LinearLayout.LayoutParams lpSub = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lpSub.topMargin = dp(8);
        box.addView(sub, lpSub);
        return box;
    }

    private LinearLayout buildErrorView() {
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setGravity(Gravity.CENTER);
        box.setPadding(dp(32), dp(32), dp(32), dp(32));
        box.setBackgroundColor(0xFFFAF7F1);
        box.setClickable(true);

        TextView title = new TextView(this);
        title.setText("页面没有加载出来");
        title.setTextColor(0xFF2B2822);
        title.setTextSize(21f);
        title.setTypeface(Typeface.create("serif", Typeface.BOLD));
        title.setGravity(Gravity.CENTER);
        box.addView(title);

        TextView desc = new TextView(this);
        desc.setText("请点下面按钮重试。\n记录保存在本机，不会丢失。");
        desc.setTextColor(0xFF7B6F60);
        desc.setTextSize(13f);
        desc.setGravity(Gravity.CENTER);
        desc.setLineSpacing(dp(3), 1f);
        LinearLayout.LayoutParams lpDesc = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lpDesc.topMargin = dp(10);
        box.addView(desc, lpDesc);

        Button retry = new Button(this);
        retry.setText("重新加载");
        retry.setAllCaps(false);
        retry.setTextColor(0xFFFFF9EF);
        retry.setTextSize(14f);
        retry.setTypeface(Typeface.DEFAULT_BOLD);
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(0xFF3E3328);
        bg.setCornerRadius(dp(24));
        retry.setBackground(bg);
        retry.setPadding(dp(30), 0, dp(30), 0);
        LinearLayout.LayoutParams lpRetry = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, dp(46));
        lpRetry.topMargin = dp(22);
        retry.setOnClickListener(new RetryClickListener());
        box.addView(retry, lpRetry);
        return box;
    }

    private void configureWebView() {
        WebSettings s = webView.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setAllowFileAccess(true);          // 加载 APK 内置的 assets/www
        s.setAllowContentAccess(true);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setCacheMode(WebSettings.LOAD_DEFAULT);
        s.setJavaScriptCanOpenWindowsAutomatically(false);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setDisplayZoomControls(false);
        s.setUserAgentString(s.getUserAgentString() + " JieshouAndroid/2.1");
        if (Build.VERSION.SDK_INT >= 26) {
            s.setSafeBrowsingEnabled(true);
        }

        CookieManager cookies = CookieManager.getInstance();
        cookies.setAcceptCookie(true);
        cookies.setAcceptThirdPartyCookies(webView, false);

        webView.addJavascriptInterface(new AndroidBridge(), "JieshouAndroid");
        webView.setWebViewClient(new AppWebViewClient());
        webView.setWebChromeClient(new AppChromeClient());
        webView.setDownloadListener(new AppDownloadListener());
    }

    /** 供页面 JS 调用：把导出的 JSON 备份写到应用专属目录（无需存储权限）。 */
    private class AndroidBridge {
        @JavascriptInterface
        public String saveBackupFile(String filename, String content) {
            try {
                String safe = filename == null ? "" : filename.replaceAll("[\\\\/:*?\"<>|\\s]", "_");
                if (safe.isEmpty()) safe = "jieshou-backup.json";
                if (!safe.toLowerCase().endsWith(".json")) safe = safe + ".json";
                File dir = getExternalFilesDir(android.os.Environment.DIRECTORY_DOCUMENTS);
                if (dir == null) dir = new File(getFilesDir(), "backups");
                if (!dir.exists() && !dir.mkdirs()) return "";
                File out = new File(dir, safe);
                FileOutputStream fos = new FileOutputStream(out);
                try {
                    fos.write((content == null ? "" : content).getBytes(StandardCharsets.UTF_8));
                    fos.flush();
                } finally {
                    fos.close();
                }
                return out.getAbsolutePath();
            } catch (Exception e) {
                return "";
            }
        }

        @JavascriptInterface
        public String appVersion() {
            return "2.1.0";
        }
    }

    private class RetryClickListener implements View.OnClickListener {
        @Override
        public void onClick(View v) {
            errorView.setVisibility(View.GONE);
            loadingView.setVisibility(View.VISIBLE);
            webView.loadUrl(START_URL);
        }
    }

    private class AppWebViewClient extends WebViewClient {
        @Override
        @SuppressWarnings("deprecation")
        public boolean shouldOverrideUrlLoading(WebView view, String url) {
            return handleUri(Uri.parse(url));
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            return handleUri(request.getUrl());
        }

        @Override
        public void onPageFinished(WebView view, String url) {
            pageLoadedOnce = true;
            loadingView.setVisibility(View.GONE);
            errorView.setVisibility(View.GONE);
        }

        @Override
        public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
            if (request != null && request.isForMainFrame()) {
                loadingView.setVisibility(View.GONE);
                errorView.setVisibility(View.VISIBLE);
            }
        }
    }

    private class AppChromeClient extends WebChromeClient {
        @Override
        public boolean onShowFileChooser(WebView view,
                                         ValueCallback<Uri[]> callback,
                                         FileChooserParams params) {
            if (filePathCallback != null) {
                filePathCallback.onReceiveValue(null);
            }
            filePathCallback = callback;
            String mime = "*/*";
            String[] accepts = params != null ? params.getAcceptTypes() : null;
            if (accepts != null && accepts.length > 0 && accepts[0] != null) {
                String a = accepts[0].trim().toLowerCase();
                if (a.startsWith("image")) mime = "image/*";
                else if (a.contains("json")) mime = "application/json";
                else if (a.contains("text")) mime = "text/*";
            }
            Intent intent = new Intent(Intent.ACTION_GET_CONTENT);
            intent.addCategory(Intent.CATEGORY_OPENABLE);
            intent.setType(mime);
            try {
                startActivityForResult(Intent.createChooser(intent, "选择文件"), REQ_FILE);
                return true;
            } catch (ActivityNotFoundException e) {
                filePathCallback = null;
                Toast.makeText(MainActivity.this, "没有找到可用的文件选择器", Toast.LENGTH_SHORT).show();
                return false;
            }
        }
    }

    private class AppDownloadListener implements DownloadListener {
        @Override
        public void onDownloadStart(String url, String userAgent, String contentDisposition,
                                    String mimetype, long contentLength) {
            if (url == null) return;
            if (url.startsWith("blob:") || url.startsWith("data:")) {
                Toast.makeText(MainActivity.this, "请使用页面里的「导出备份」按钮保存到手机", Toast.LENGTH_LONG).show();
                return;
            }
            try {
                startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
            } catch (Exception e) {
                Toast.makeText(MainActivity.this, "无法打开下载链接", Toast.LENGTH_SHORT).show();
            }
        }
    }

    private boolean handleUri(Uri uri) {
        if (uri == null) return true;
        String scheme = uri.getScheme();
        if (scheme == null) return true;
        scheme = scheme.toLowerCase();
        if ("file".equals(scheme)) {
            // 应用内页面（assets/www）直接加载，其它 file 地址拦截
            String path = uri.getPath();
            return path == null || !path.startsWith("/android_asset/www/");
        }
        if ("http".equals(scheme) || "https".equals(scheme)) {
            try {
                startActivity(new Intent(Intent.ACTION_VIEW, uri));
            } catch (Exception ignored) { }
            return true;
        }
        if ("tel".equals(scheme) || "mailto".equals(scheme) || "sms".equals(scheme)) {
            try {
                startActivity(new Intent(Intent.ACTION_VIEW, uri));
            } catch (Exception ignored) { }
            return true;
        }
        return true;
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        if (requestCode == REQ_FILE) {
            Uri[] results = null;
            if (resultCode == RESULT_OK && data != null) {
                if (data.getClipData() != null) {
                    ClipData clip = data.getClipData();
                    results = new Uri[clip.getItemCount()];
                    for (int i = 0; i < clip.getItemCount(); i++) {
                        results[i] = clip.getItemAt(i).getUri();
                    }
                } else if (data.getData() != null) {
                    results = new Uri[]{ data.getData() };
                }
            }
            if (filePathCallback != null) {
                filePathCallback.onReceiveValue(results);
                filePathCallback = null;
            }
            return;
        }
        super.onActivityResult(requestCode, resultCode, data);
    }

    @Override
    public void onBackPressed() {
        if (errorView != null && errorView.getVisibility() == View.VISIBLE) {
            errorView.setVisibility(View.GONE);
            loadingView.setVisibility(View.VISIBLE);
            webView.loadUrl(START_URL);
            return;
        }
        if (webView == null) { moveTaskToBack(true); return; }
        // 先交给页面处理返回（关闭弹层 / 对话框 / 胎动全屏，或从其它 Tab 回到「今天」），都没处理才退到后台
        webView.evaluateJavascript(
                "(function(){try{return !!(window.JS&&JS.app&&JS.app.androidBack&&JS.app.androidBack());}catch(e){return false;}})();",
                new ValueCallback<String>() {
                    @Override
                    public void onReceiveValue(String value) {
                        if (!"true".equals(value)) fallbackBack();
                    }
                });
    }

    private void fallbackBack() {
        if (webView == null) { moveTaskToBack(true); return; }
        String url = webView.getUrl();
        boolean atRoot = url == null || url.startsWith(ASSET_WWW);
        if (!atRoot && webView.canGoBack()) { webView.goBack(); return; }
        moveTaskToBack(true);
    }

    @Override
    protected void onPause() {
        super.onPause();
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
            webView.stopLoading();
            webView.setWebChromeClient(null);
            webView.setWebViewClient(null);
            if (webView.getParent() instanceof ViewGroup) {
                ((ViewGroup) webView.getParent()).removeView(webView);
            }
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }
}
