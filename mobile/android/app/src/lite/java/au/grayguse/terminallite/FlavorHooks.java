package au.grayguse.terminallite;

import android.app.Application;
import android.util.Log;

/** GrayGuse Terminal Lite: bootstraps the DJI Mobile SDK v5 and registers the DJI plugin. */
final class FlavorHooks {
    static void attach(Application app) {
        // DJI MSDK v5 must install its helper before anything else runs (called by reflection so a renamed
        // helper in a future SDK fails softly instead of crashing the app).
        try { Class.forName("com.cySdkyc.clx.Helper").getMethod("install", Application.class).invoke(null, app); }
        catch (Throwable t) { Log.w("GrayGuse", "DJI helper not installed: " + t); }
    }
    static void registerPlugins(MainActivity a) { a.registerPlugin(GgDjiPlugin.class); }
}
