package au.grayguse.terminallite;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.security.MessageDigest;
import java.security.SecureRandom;
import java.security.cert.CertificateException;
import java.security.cert.X509Certificate;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.TimeUnit;

import javax.net.ssl.SSLContext;
import javax.net.ssl.TrustManager;
import javax.net.ssl.X509TrustManager;

import okhttp3.OkHttpClient;
import okhttp3.Request;
import okhttp3.Response;
import okhttp3.WebSocket;
import okhttp3.WebSocketListener;

/**
 * Terminal link: a TLS WebSocket that trusts exactly one certificate – the terminal's, identified by the SHA-256
 * fingerprint carried in the pairing QR code. Any other certificate (or a man in the middle) is refused.
 */
@CapacitorPlugin(name = "GgLink")
public class GgLinkPlugin extends Plugin {
    private final Map<String, WebSocket> sockets = new ConcurrentHashMap<>();

    static final class PinnedTrust implements X509TrustManager {
        private final String fingerprint;
        PinnedTrust(String fingerprint) { this.fingerprint = fingerprint.toLowerCase(); }
        @Override public void checkClientTrusted(X509Certificate[] chain, String authType) throws CertificateException { throw new CertificateException("client certificates not used"); }
        @Override public void checkServerTrusted(X509Certificate[] chain, String authType) throws CertificateException {
            if (chain == null || chain.length == 0) throw new CertificateException("no certificate");
            try {
                byte[] d = MessageDigest.getInstance("SHA-256").digest(chain[0].getEncoded());
                StringBuilder sb = new StringBuilder();
                for (byte b : d) sb.append(String.format("%02x", b));
                if (!MessageDigest.isEqual(sb.toString().getBytes(), fingerprint.getBytes())) throw new CertificateException("terminal certificate does not match the pairing code");
            } catch (java.security.NoSuchAlgorithmException e) { throw new CertificateException(e); }
        }
        @Override public X509Certificate[] getAcceptedIssuers() { return new X509Certificate[0]; }
    }

    @PluginMethod
    public void open(PluginCall call) {
        String url = call.getString("url"), fp = call.getString("fingerprint");
        if (url == null || fp == null || !url.startsWith("wss://") || !fp.matches("[0-9a-fA-F]{64}")) { call.reject("INVALID LINK"); return; }
        try {
            PinnedTrust trust = new PinnedTrust(fp);
            SSLContext ssl = SSLContext.getInstance("TLS");
            ssl.init(null, new TrustManager[]{ trust }, new SecureRandom());
            // The certificate is pinned, so the host name (an IP address on the local network) is not checked.
            OkHttpClient client = new OkHttpClient.Builder()
                .sslSocketFactory(ssl.getSocketFactory(), trust)
                .hostnameVerifier((h, s) -> true)
                .connectTimeout(8, TimeUnit.SECONDS)
                .pingInterval(15, TimeUnit.SECONDS)
                .build();
            String id = UUID.randomUUID().toString();
            final boolean[] answered = { false };
            WebSocket ws = client.newWebSocket(new Request.Builder().url(url).build(), new WebSocketListener() {
                @Override public void onOpen(WebSocket w, Response r) { if (!answered[0]) { answered[0] = true; JSObject o = new JSObject(); o.put("id", id); call.resolve(o); } }
                @Override public void onMessage(WebSocket w, String text) { JSObject o = new JSObject(); o.put("id", id); o.put("text", text); notifyListeners("message", o); }
                @Override public void onClosed(WebSocket w, int code, String reason) { closed(id, code, reason); }
                @Override public void onClosing(WebSocket w, int code, String reason) { w.close(code, reason); }
                @Override public void onFailure(WebSocket w, Throwable t, Response r) {
                    if (!answered[0]) { answered[0] = true; call.reject("CANNOT REACH TERMINAL: " + t.getMessage()); }
                    closed(id, 1006, String.valueOf(t.getMessage()));
                }
            });
            sockets.put(id, ws);
        } catch (Exception e) { call.reject(e.getMessage()); }
    }

    private void closed(String id, int code, String reason) {
        if (sockets.remove(id) == null) return;
        JSObject o = new JSObject(); o.put("id", id); o.put("code", code); o.put("reason", reason);
        notifyListeners("closed", o);
    }

    @PluginMethod
    public void send(PluginCall call) {
        WebSocket ws = sockets.get(call.getString("id", ""));
        if (ws == null) { call.reject("LINK CLOSED"); return; }
        ws.send(call.getString("text", ""));
        call.resolve();
    }

    @PluginMethod
    public void close(PluginCall call) {
        WebSocket ws = sockets.remove(call.getString("id", ""));
        if (ws != null) ws.close(1000, "closed by phone");
        call.resolve();
    }

    @Override protected void handleOnDestroy() { for (WebSocket ws : sockets.values()) ws.cancel(); sockets.clear(); }
}
