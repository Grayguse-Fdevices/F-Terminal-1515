package au.grayguse.terminallite;

import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.ImageFormat;
import android.graphics.Rect;
import android.graphics.YuvImage;
import android.os.Handler;
import android.os.Looper;
import android.util.Base64;
import android.view.SurfaceHolder;
import android.view.SurfaceView;
import android.view.ViewGroup;
import android.widget.FrameLayout;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.ByteArrayOutputStream;

import dji.sdk.keyvalue.key.DJIBatteryKey;
import dji.sdk.keyvalue.key.DJICameraKey;
import dji.sdk.keyvalue.key.DJIFlightAssistantKey;
import dji.sdk.keyvalue.key.DJIFlightControllerKey;
import dji.sdk.keyvalue.key.DJIGimbalKey;
import dji.sdk.keyvalue.key.DJIKey;
import dji.sdk.keyvalue.key.DJIProductKey;
import dji.sdk.keyvalue.key.KeyTools;
import dji.sdk.keyvalue.value.common.Attitude;
import dji.sdk.keyvalue.value.common.ComponentIndexType;
import dji.sdk.keyvalue.value.common.EmptyMsg;
import dji.sdk.keyvalue.value.common.LocationCoordinate2D;
import dji.sdk.keyvalue.value.common.LocationCoordinate3D;
import dji.sdk.keyvalue.value.common.Velocity3D;
import dji.sdk.keyvalue.value.flightassistant.AuxiliaryLightMode;
import dji.sdk.keyvalue.value.gimbal.CtrlInfo;
import dji.sdk.keyvalue.value.gimbal.GimbalSpeedRotation;
import dji.sdk.keyvalue.value.product.ProductType;
import dji.v5.common.callback.CommonCallbacks;
import dji.v5.common.error.IDJIError;
import dji.v5.common.register.DJISDKInitEvent;
import dji.v5.manager.KeyManager;
import dji.v5.manager.SDKManager;
import dji.v5.manager.aircraft.virtualstick.Stick;
import dji.v5.manager.aircraft.virtualstick.VirtualStickManager;
import dji.v5.manager.datacenter.MediaDataCenter;
import dji.v5.manager.interfaces.ICameraStreamManager;
import dji.v5.manager.interfaces.IVirtualStickManager;
import dji.v5.manager.interfaces.SDKManagerCallback;

/**
 * DJI Mobile SDK v5 for GrayGuse Terminal Lite (DJI Mini 3 / Mini 3 Pro / Mini 4 Pro and other MSDK v5 aircraft).
 * Telemetry 5 Hz, camera picture on a native surface under the transparent WebView, virtual stick for the
 * terminal bridge, take-off / land / RTH / hold, gimbal speed, photo / record, payload drop via the bottom
 * auxiliary light (the usual trigger of Mini drop rigs). The DJI remote controller always has priority.
 */
@CapacitorPlugin(name = "GgDji")
public class GgDjiPlugin extends Plugin {
    private final Handler main = new Handler(Looper.getMainLooper());
    private volatile boolean registered = false, connected = false;
    private volatile String model = null, registerDetail = "STARTING DJI SDK…";
    private volatile LocationCoordinate3D loc; private volatile Velocity3D vel; private volatile Attitude att; private volatile LocationCoordinate2D home;
    private volatile Integer battery, sats, timeLeft; private volatile String mode; private volatile Boolean flying; private volatile Double heading;
    private SurfaceView video; private android.view.Surface surface;
    private volatile byte[] lastFrame; private volatile int frameW, frameH; private volatile String source = "visible";
    private final Runnable telemetryTick = new Runnable() { @Override public void run() { emitTelemetry(); main.postDelayed(this, 200); } };
    private final ICameraStreamManager.CameraFrameListener frames = (data, offset, length, width, height, format) -> {
        byte[] copy = new byte[length]; System.arraycopy(data, offset, copy, 0, length);
        lastFrame = copy; frameW = width; frameH = height;
    };

    @Override public void load() { main.post(telemetryTick); }

    @PluginMethod
    public void init(PluginCall call) {
        if (registered) { call.resolve(result(true, "REGISTERED")); return; }
        SDKManager.getInstance().init(getContext(), new SDKManagerCallback() {
            @Override public void onRegisterSuccess() { registered = true; registerDetail = "DJI SDK READY – CONNECT THE CONTROLLER"; startListening(); }
            @Override public void onRegisterFailure(IDJIError e) { registerDetail = "DJI REGISTRATION FAILED: " + e.description() + " (check the DJI App Key and internet for first activation)"; }
            @Override public void onProductDisconnect(int id) { connected = false; model = null; emitConnection(); }
            @Override public void onProductConnect(int id) { connected = true; readModel(); emitConnection(); }
            @Override public void onProductChanged(int id) { readModel(); }
            @Override public void onInitProcess(DJISDKInitEvent event, int total) { if (event == DJISDKInitEvent.INITIALIZE_COMPLETE) SDKManager.getInstance().registerApp(); }
            @Override public void onDatabaseDownloadProgress(long cur, long total) {}
        });
        call.resolve(result(false, registerDetail));
    }

    private JSObject result(boolean ok, String detail) { JSObject o = new JSObject(); o.put("registered", ok); o.put("ok", ok); o.put("detail", detail); return o; }

    private void readModel() {
        KeyManager.getInstance().getValue(KeyTools.createKey(DJIProductKey.KeyProductType), new CommonCallbacks.CompletionCallbackWithParam<ProductType>() {
            @Override public void onSuccess(ProductType t) { model = t == null ? "DJI AIRCRAFT" : t.name().replace('_', ' '); emitConnection(); }
            @Override public void onFailure(IDJIError e) { model = "DJI AIRCRAFT"; emitConnection(); }
        });
    }

    private <T> void listen(DJIKey<T> key, CommonCallbacks.KeyListener<T> l) { KeyManager.getInstance().listen(key, this, l); }
    private void startListening() {
        listen(KeyTools.createKey(DJIFlightControllerKey.KeyAircraftLocation3D), (o, n) -> loc = n);
        listen(KeyTools.createKey(DJIFlightControllerKey.KeyAircraftVelocity), (o, n) -> vel = n);
        listen(KeyTools.createKey(DJIFlightControllerKey.KeyAircraftAttitude), (o, n) -> att = n);
        listen(KeyTools.createKey(DJIFlightControllerKey.KeyHomeLocation), (o, n) -> home = n);
        listen(KeyTools.createKey(DJIFlightControllerKey.KeyGPSSatelliteCount), (o, n) -> sats = n);
        listen(KeyTools.createKey(DJIFlightControllerKey.KeyFlightModeString), (o, n) -> mode = n);
        listen(KeyTools.createKey(DJIFlightControllerKey.KeyIsFlying), (o, n) -> flying = n);
        listen(KeyTools.createKey(DJIFlightControllerKey.KeyCompassHeading), (o, n) -> heading = n);
        listen(KeyTools.createKey(DJIFlightControllerKey.KeyRemainingFlightTime), (o, n) -> timeLeft = n);
        listen(KeyTools.createKey(DJIBatteryKey.KeyChargeRemainingInPercent), (o, n) -> battery = n);
        MediaDataCenter.getInstance().getCameraStreamManager().addFrameListener(ComponentIndexType.LEFT_OR_MAIN, ICameraStreamManager.FrameFormat.NV21, frames);
    }

    private void emitConnection() { JSObject o = new JSObject(); o.put("connected", connected); o.put("model", model); notifyListeners("connection", o); }
    private void emitTelemetry() {
        if (!connected) return;
        JSObject t = new JSObject();
        if (loc != null) { t.put("lat", loc.getLatitude()); t.put("lon", loc.getLongitude()); t.put("altM", loc.getAltitude()); }
        if (vel != null) { t.put("hSpeedMs", Math.hypot(nz(vel.getX()), nz(vel.getY()))); t.put("vSpeedMs", -nz(vel.getZ())); }
        if (att != null) { t.put("pitchDeg", att.getPitch()); t.put("rollDeg", att.getRoll()); }
        if (heading != null) t.put("headingDeg", (heading + 360) % 360);
        if (battery != null) t.put("batteryPct", battery);
        if (sats != null) t.put("gpsSats", sats);
        if (mode != null) t.put("mode", mode);
        if (flying != null) t.put("flying", flying);
        if (timeLeft != null) t.put("flightTimeLeftS", timeLeft);
        if (loc != null && home != null) t.put("homeDistM", distance(loc.getLatitude(), loc.getLongitude(), home.getLatitude(), home.getLongitude()));
        notifyListeners("telemetry", t);
    }
    private static double nz(Double d) { return d == null ? 0 : d; }
    private static double distance(Double a, Double b, Double c, Double d) {
        if (a == null || b == null || c == null || d == null) return 0;
        double r = 6371000, p1 = Math.toRadians(a), p2 = Math.toRadians(c), dp = p2 - p1, dl = Math.toRadians(d - b);
        double h = Math.sin(dp / 2) * Math.sin(dp / 2) + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) * Math.sin(dl / 2);
        return 2 * r * Math.asin(Math.sqrt(h));
    }

    @PluginMethod
    public void status(PluginCall call) {
        JSObject o = new JSObject(); o.put("connected", connected); o.put("model", model); o.put("irCamera", false);
        o.put("detail", connected ? "CONNECTED" : registerDetail); call.resolve(o);
    }

    /** Camera picture on a native surface under the transparent WebView. */
    @PluginMethod
    public void showVideo(PluginCall call) {
        boolean visible = Boolean.TRUE.equals(call.getBoolean("visible", false));
        source = "ir".equals(call.getString("source")) ? "ir" : "visible";
        getActivity().runOnUiThread(() -> {
            if (visible && video == null) {
                video = new SurfaceView(getContext());
                ViewGroup root = (ViewGroup) getBridge().getWebView().getParent();
                root.addView(video, 0, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
                video.getHolder().addCallback(new SurfaceHolder.Callback() {
                    @Override public void surfaceCreated(SurfaceHolder h) {}
                    @Override public void surfaceChanged(SurfaceHolder h, int f, int w, int hh) {
                        surface = h.getSurface();
                        MediaDataCenter.getInstance().getCameraStreamManager().putCameraStreamSurface(ComponentIndexType.LEFT_OR_MAIN, surface, w, hh, ICameraStreamManager.ScaleType.CENTER_INSIDE);
                    }
                    @Override public void surfaceDestroyed(SurfaceHolder h) { if (surface != null) MediaDataCenter.getInstance().getCameraStreamManager().removeCameraStreamSurface(surface); surface = null; }
                });
            } else if (!visible && video != null) {
                ((ViewGroup) video.getParent()).removeView(video); video = null;
            }
            call.resolve();
        });
    }

    @PluginMethod
    public void virtualStick(PluginCall call) {
        boolean enable = Boolean.TRUE.equals(call.getBoolean("enable", false));
        CommonCallbacks.CompletionCallback cb = new CommonCallbacks.CompletionCallback() {
            @Override public void onSuccess() { call.resolve(result(true, enable ? "VIRTUAL STICK ON" : "VIRTUAL STICK OFF")); }
            @Override public void onFailure(IDJIError e) { call.resolve(result(false, e.description())); }
        };
        if (enable) { VirtualStickManager.getInstance().setVirtualStickAdvancedModeEnabled(false); VirtualStickManager.getInstance().enableVirtualStick(cb); }
        else VirtualStickManager.getInstance().disableVirtualStick(cb);
    }

    /** Sticks −1…1 (already scaled by the terminal's speed limit) → DJI stick positions ±660. */
    @PluginMethod
    public void stick(PluginCall call) {
        int max = Stick.MAX_STICK_POSITION_ABS;
        IVirtualStickManager vs = VirtualStickManager.getInstance();
        vs.getLeftStick().setVerticalPosition(pos(call, "throttle", max));
        vs.getLeftStick().setHorizontalPosition(pos(call, "yaw", max));
        vs.getRightStick().setVerticalPosition(pos(call, "pitch", max));
        vs.getRightStick().setHorizontalPosition(pos(call, "roll", max));
        call.resolve();
    }
    private static int pos(PluginCall c, String k, int max) { double v = c.getDouble(k, 0.0); return (int) Math.round(Math.max(-1, Math.min(1, v)) * max); }

    @PluginMethod
    public void gimbal(PluginCall call) {
        double tilt = call.getDouble("tilt", 0.0), pan = call.getDouble("pan", 0.0);
        KeyManager.getInstance().performAction(KeyTools.createKey(DJIGimbalKey.KeyRotateBySpeed), new GimbalSpeedRotation(tilt * 20.0, pan * 20.0, 0.0, new CtrlInfo()), done(call, "GIMBAL"));
    }

    @PluginMethod
    public void command(PluginCall call) {
        String cmd = call.getString("cmd", "");
        KeyManager km = KeyManager.getInstance();
        switch (cmd) {
            case "takeoff": km.performAction(KeyTools.createKey(DJIFlightControllerKey.KeyStartTakeoff), done(call, "TAKING OFF")); break;
            case "land": km.performAction(KeyTools.createKey(DJIFlightControllerKey.KeyStartAutoLanding), done(call, "LANDING")); break;
            case "rth": km.performAction(KeyTools.createKey(DJIFlightControllerKey.KeyStartGoHome), done(call, "RETURNING HOME")); break;
            case "hold":
                km.performAction(KeyTools.createKey(DJIFlightControllerKey.KeyStopGoHome), done(null, ""));
                km.performAction(KeyTools.createKey(DJIFlightControllerKey.KeyStopAutoLanding), done(null, ""));
                IVirtualStickManager vs = VirtualStickManager.getInstance();
                vs.getLeftStick().setVerticalPosition(0); vs.getLeftStick().setHorizontalPosition(0); vs.getRightStick().setVerticalPosition(0); vs.getRightStick().setHorizontalPosition(0);
                call.resolve(result(true, "HOLDING POSITION")); break;
            case "photo": km.performAction(KeyTools.createKey(DJICameraKey.KeyStartShootPhoto, ComponentIndexType.LEFT_OR_MAIN), done(call, "PHOTO TAKEN")); break;
            case "record-start": km.performAction(KeyTools.createKey(DJICameraKey.KeyStartRecord, ComponentIndexType.LEFT_OR_MAIN), done(call, "RECORDING")); break;
            case "record-stop": km.performAction(KeyTools.createKey(DJICameraKey.KeyStopRecord, ComponentIndexType.LEFT_OR_MAIN), done(call, "RECORDING STOPPED")); break;
            case "drop":
                // Payload release: pulse the bottom auxiliary light (trigger of common Mini drop rigs) for 1.5 s.
                km.setValue(KeyTools.createKey(DJIFlightAssistantKey.KeyBottomAuxiliaryLightMode), AuxiliaryLightMode.ON, new CommonCallbacks.CompletionCallback() {
                    @Override public void onSuccess() { main.postDelayed(() -> km.setValue(KeyTools.createKey(DJIFlightAssistantKey.KeyBottomAuxiliaryLightMode), AuxiliaryLightMode.OFF, NOOP), 1500); call.resolve(result(true, "PAYLOAD RELEASED")); }
                    @Override public void onFailure(IDJIError e) { call.resolve(result(false, "DROP FAILED: " + e.description())); }
                });
                break;
            default: call.reject("UNKNOWN COMMAND");
        }
    }
    private static final CommonCallbacks.CompletionCallback NOOP = new CommonCallbacks.CompletionCallback() { @Override public void onSuccess() {} @Override public void onFailure(IDJIError e) {} };
    private CommonCallbacks.CompletionCallbackWithParam<EmptyMsg> done(PluginCall call, String ok) {
        return new CommonCallbacks.CompletionCallbackWithParam<EmptyMsg>() {
            @Override public void onSuccess(EmptyMsg m) { if (call != null) call.resolve(result(true, ok)); }
            @Override public void onFailure(IDJIError e) { if (call != null) call.resolve(result(false, e.description())); }
        };
    }

    /** Latest camera frame as a small JPEG (base64) for the terminal. */
    @PluginMethod
    public void frame(PluginCall call) {
        byte[] f = lastFrame; int w = frameW, h = frameH, maxW = call.getInt("maxWidth", 640);
        JSObject o = new JSObject(); o.put("source", source);
        if (f == null || w <= 0 || h <= 0) { o.put("jpeg", null); call.resolve(o); return; }
        try {
            ByteArrayOutputStream big = new ByteArrayOutputStream();
            new YuvImage(f, ImageFormat.NV21, w, h, null).compressToJpeg(new Rect(0, 0, w, h), 70, big);
            byte[] jpeg = big.toByteArray();
            if (w > maxW) {
                Bitmap b = BitmapFactory.decodeByteArray(jpeg, 0, jpeg.length);
                Bitmap s = Bitmap.createScaledBitmap(b, maxW, Math.round(h * (maxW / (float) w)), true);
                ByteArrayOutputStream small = new ByteArrayOutputStream(); s.compress(Bitmap.CompressFormat.JPEG, 65, small);
                b.recycle(); s.recycle(); jpeg = small.toByteArray();
            }
            o.put("jpeg", Base64.encodeToString(jpeg, Base64.NO_WRAP));
        } catch (Exception e) { o.put("jpeg", null); }
        call.resolve(o);
    }

    @Override protected void handleOnDestroy() {
        main.removeCallbacks(telemetryTick);
        try { KeyManager.getInstance().cancelListen(this); MediaDataCenter.getInstance().getCameraStreamManager().removeFrameListener(frames); } catch (Throwable ignored) {}
    }
}
