package au.grayguse.terminallite;

import android.graphics.Color;
import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(GgLinkPlugin.class);
        registerPlugin(GgDevicePlugin.class);
        FlavorHooks.registerPlugins(this);
        super.onCreate(savedInstanceState);
        // Transparent WebView so the DJI camera picture (a native view underneath) shows through the cockpit.
        getBridge().getWebView().setBackgroundColor(Color.TRANSPARENT);
    }
}
