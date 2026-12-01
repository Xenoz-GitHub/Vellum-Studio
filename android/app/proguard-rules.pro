# Keep JavaScript bridge methods callable from the WebView.
-keepclassmembers class ph.vellum.studio.MainActivity$* {
    @android.webkit.JavascriptInterface <methods>;
}
-keepattributes JavascriptInterface
