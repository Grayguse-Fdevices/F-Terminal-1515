package au.grayguse.terminallite;

import android.app.Application;

/** FT1515: connectivity only – no DJI SDK. */
final class FlavorHooks {
    static void attach(Application app) {}
    static void registerPlugins(MainActivity a) {}
}
