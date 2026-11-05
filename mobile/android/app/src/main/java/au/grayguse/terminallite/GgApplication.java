package au.grayguse.terminallite;

import android.app.Application;
import android.content.Context;

public class GgApplication extends Application {
    @Override protected void attachBaseContext(Context base) {
        super.attachBaseContext(base);
        FlavorHooks.attach(this); // DJI SDK bootstrap in GrayGuse Terminal Lite; nothing in FT1515
    }
}
