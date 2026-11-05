package au.grayguse.terminallite;

import android.app.ActivityManager;
import android.app.admin.DevicePolicyManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.os.BatteryManager;
import android.view.WindowManager;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Keep-awake, battery and ZEROISE (lock the phone, wipe all GrayGuse data on the phone, close the app). */
@CapacitorPlugin(name = "GgDevice")
public class GgDevicePlugin extends Plugin {

    @PluginMethod
    public void keepAwake(PluginCall call) {
        boolean on = Boolean.TRUE.equals(call.getBoolean("on", true));
        getActivity().runOnUiThread(() -> {
            if (on) getActivity().getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            else getActivity().getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            call.resolve();
        });
    }

    @PluginMethod
    public void battery(PluginCall call) {
        Intent b = getContext().registerReceiver(null, new IntentFilter(Intent.ACTION_BATTERY_CHANGED));
        JSObject o = new JSObject();
        if (b != null) {
            int level = b.getIntExtra(BatteryManager.EXTRA_LEVEL, -1), scale = b.getIntExtra(BatteryManager.EXTRA_SCALE, 100);
            int status = b.getIntExtra(BatteryManager.EXTRA_STATUS, -1);
            o.put("percent", level < 0 ? 0 : Math.round(level * 100f / scale));
            o.put("charging", status == BatteryManager.BATTERY_STATUS_CHARGING || status == BatteryManager.BATTERY_STATUS_FULL);
        }
        call.resolve(o);
    }

    /**
     * ZEROISE: lock the screen (if "lock the screen" was allowed for GrayGuse), then wipe every file and setting of
     * this app and close it. An ordinary app cannot switch a phone off; this is the closest safe equivalent.
     */
    @PluginMethod
    public void lockAndExit(PluginCall call) {
        Context ctx = getContext();
        DevicePolicyManager dpm = (DevicePolicyManager) ctx.getSystemService(Context.DEVICE_POLICY_SERVICE);
        ComponentName admin = new ComponentName(ctx, GgAdminReceiver.class);
        boolean locked = false;
        if (dpm != null && dpm.isAdminActive(admin)) { dpm.lockNow(); locked = true; }
        JSObject o = new JSObject();
        o.put("locked", locked);
        o.put("detail", locked ? "PHONE LOCKED, APP DATA WIPED" : "APP DATA WIPED (ALLOW SCREEN LOCK IN SETTINGS TO ALSO LOCK THE PHONE)");
        call.resolve(o);
        ActivityManager am = (ActivityManager) ctx.getSystemService(Context.ACTIVITY_SERVICE);
        getActivity().runOnUiThread(() -> { if (am != null) am.clearApplicationUserData(); else getActivity().finishAndRemoveTask(); });
    }

    /** Ask the user once to allow GrayGuse to lock the screen (used by ZEROISE). */
    @PluginMethod
    public void requestLockPermission(PluginCall call) {
        Intent i = new Intent(DevicePolicyManager.ACTION_ADD_DEVICE_ADMIN);
        i.putExtra(DevicePolicyManager.EXTRA_DEVICE_ADMIN, new ComponentName(getContext(), GgAdminReceiver.class));
        i.putExtra(DevicePolicyManager.EXTRA_ADD_EXPLANATION, "ZEROISE locks the phone after wiping GrayGuse data.");
        getActivity().startActivity(i);
        call.resolve();
    }
}
