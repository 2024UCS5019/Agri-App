package com.agriapp.fleet.data;

import android.content.Context;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.NetworkInfo;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;

import com.agriapp.fleet.model.Models;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class AgriCloudSync {

    public static final String API_BASE = "https://agri-backend-olr3.onrender.com/api";
    public static final String AI_CHAT_URL = "https://agri-app-ds2j.vercel.app/api/ai-chat";

    private static final ExecutorService EXECUTOR = Executors.newFixedThreadPool(4);
    private static final Handler MAIN = new Handler(Looper.getMainLooper());

    public static boolean isNetworkAvailable(Context ctx) {
        try {
            ConnectivityManager cm = (ConnectivityManager) ctx.getApplicationContext().getSystemService(Context.CONNECTIVITY_SERVICE);
            if (cm == null) return true;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                Network nw = cm.getActiveNetwork();
                if (nw == null) return false;
                NetworkCapabilities caps = cm.getNetworkCapabilities(nw);
                return caps != null && caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET);
            } else {
                NetworkInfo info = cm.getActiveNetworkInfo();
                return info != null && info.isConnected();
            }
        } catch (Exception e) {
            return true;
        }
    }

    public interface AuthCallback {
        void onResult(boolean success, Models.User user, String message);
    }

    public interface SyncCallback {
        void onComplete(boolean onlineSynced, String message);
    }

    public interface AiCallback {
        void onReply(Models.ChatMessage reply, boolean fromCloud);
    }

    // ── LOGIN (Online + Offline fallback, enforcing Driver-only for provisioned accounts) ──
    public static void login(Context ctx, String email, String password, AuthCallback cb) {
        final String cleanEmail = email.trim().toLowerCase(Locale.US);
        EXECUTOR.execute(() -> {
            AgriLocalDb db = AgriLocalDb.getInstance(ctx);
            try {
                JSONObject req = new JSONObject();
                req.put("email", cleanEmail);
                req.put("password", password);

                HttpResult res = request("POST", API_BASE + "/auth/login", req.toString(), null);
                if (res.code >= 200 && res.code < 300) {
                    JSONObject data = new JSONObject(res.body);
                    if (data.optBoolean("success", false) && data.has("user")) {
                        Models.User u = parseUser(data.getJSONObject("user"), data.optString("token", ""));
                        if (db.isProvisionedDriverEmail(cleanEmail)) {
                            u.isProvisionedDriver = true;
                            u.role = "Driver";
                        }
                        db.saveLocalAccount(u, password);
                        new SessionPrefs(ctx).saveUser(u);
                        MAIN.post(() -> cb.onResult(true, u, data.optString("message", "Signed in!")));
                        return;
                    }
                    String errMsg = data.optString("message", "Invalid email or password.");
                    MAIN.post(() -> cb.onResult(false, null, errMsg));
                    return;
                } else if (res.code >= 400 && res.code < 500) {
                    JSONObject data = new JSONObject(res.body);
                    String errMsg = data.optString("message", "Invalid email or password.");
                    MAIN.post(() -> cb.onResult(false, null, errMsg));
                    return;
                }
            } catch (Exception ignored) {
                // Network offline -> try local SQLite account
            }

            Models.User localUser = db.authenticateLocalAccount(cleanEmail, password);
            if (localUser != null) {
                if (db.isProvisionedDriverEmail(cleanEmail)) {
                    localUser.isProvisionedDriver = true;
                    localUser.role = "Driver";
                }
                new SessionPrefs(ctx).saveUser(localUser);
                MAIN.post(() -> cb.onResult(true, localUser, "Signed in (Offline Mode)"));
            } else {
                MAIN.post(() -> cb.onResult(false, null, "Invalid credentials or no internet for first-time login."));
            }
        });
    }

    // ── SIGNUP (Online + Offline fallback) ──
    public static void signup(Context ctx, String name, String email, String password, String role, String phone, AuthCallback cb) {
        final String cleanEmail = email.trim().toLowerCase(Locale.US);
        EXECUTOR.execute(() -> {
            AgriLocalDb db = AgriLocalDb.getInstance(ctx);
            if (db.isProvisionedDriverEmail(cleanEmail)) {
                MAIN.post(() -> cb.onResult(false, null, "This email is already provisioned as a Driver account. Sign in instead."));
                return;
            }
            try {
                JSONObject req = new JSONObject();
                req.put("name", name.trim());
                req.put("email", cleanEmail);
                req.put("password", password);
                req.put("role", role);
                req.put("phone", phone.trim());

                HttpResult res = request("POST", API_BASE + "/auth/signup", req.toString(), null);
                JSONObject data = new JSONObject(res.body);
                if (res.code >= 200 && res.code < 300 && data.optBoolean("success", false)) {
                    Models.User u = data.has("user") ? parseUser(data.getJSONObject("user"), "") : new Models.User();
                    u.name = name.trim();
                    u.email = cleanEmail;
                    u.role = role;
                    u.phone = phone.trim();
                    db.saveLocalAccount(u, password);
                    MAIN.post(() -> cb.onResult(true, u, data.optString("message", "Account created! Please sign in.")));
                    return;
                } else if (res.code >= 400 && res.code < 500) {
                    MAIN.post(() -> cb.onResult(false, null, data.optString("message", "Registration failed.")));
                    return;
                }
            } catch (Exception ignored) {
                // Offline registration
            }

            Models.User offlineUser = new Models.User();
            offlineUser.id = "loc_" + cleanEmail.hashCode();
            offlineUser.name = name.trim();
            offlineUser.email = cleanEmail;
            offlineUser.role = role;
            offlineUser.phone = phone.trim();
            db.saveLocalAccount(offlineUser, password);
            MAIN.post(() -> cb.onResult(true, offlineUser, "Registered offline! Please sign in with your password."));
        });
    }

    public interface GoogleAuthCallback {
        void onResult(boolean needsRoleChoice, Models.User user, String message);
    }

    // ── CONTINUE WITH GOOGLE (Native Account Picker + Provisioned Driver Lock + Offline-First) ──
    public static void signInWithPickedGoogleEmail(Context ctx, String email, GoogleAuthCallback cb) {
        final String cleanEmail = email != null ? email.trim().toLowerCase(Locale.US) : "";
        EXECUTOR.execute(() -> {
            if (cleanEmail.isEmpty() || !cleanEmail.contains("@")) {
                MAIN.post(() -> cb.onResult(false, null, "Valid Google email is required."));
                return;
            }
            AgriLocalDb db = AgriLocalDb.getInstance(ctx);

            // Check online provisioned driver list too if internet is available
            try {
                HttpResult drvRes = request("GET", API_BASE + "/drivers", null, null);
                if (drvRes.code >= 200 && drvRes.code < 300) {
                    JSONObject data = new JSONObject(drvRes.body);
                    JSONArray arr = data.optJSONArray("drivers");
                    if (arr != null) {
                        List<Models.Driver> cloudDrivers = new ArrayList<>();
                        for (int i = 0; i < arr.length(); i++) {
                            cloudDrivers.add(parseDriver(arr.getJSONObject(i)));
                        }
                        db.mergeCloudDrivers(cloudDrivers);
                    }
                }
            } catch (Exception ignored) {}

            // 1. Strict Driver-only check for Owner-provisioned driver accounts
            Models.Driver provisioned = db.getProvisionedDriverByEmail(cleanEmail);
            if (provisioned != null || db.isProvisionedDriverEmail(cleanEmail)) {
                Models.User drv = new Models.User();
                drv.id = "drv_" + cleanEmail.hashCode();
                drv.email = cleanEmail;
                drv.name = (provisioned != null && provisioned.name != null && !provisioned.name.trim().isEmpty())
                        ? provisioned.name.trim()
                        : cleanEmail.split("@")[0];
                drv.role = "Driver";
                drv.isProvisionedDriver = true;
                drv.phone = provisioned != null ? provisioned.phone : "";
                drv.tractorModel = provisioned != null ? provisioned.assignedTractor : "";
                drv.licenseNumber = provisioned != null ? provisioned.licenseNumber : "";
                drv.token = "google_native_token";
                db.saveLocalAccount(drv, "");
                new SessionPrefs(ctx).saveUser(drv);
                MAIN.post(() -> cb.onResult(false, drv, "Signed in as Driver (" + cleanEmail + ")"));
                return;
            }

            // 2. Existing local Google/operator account
            Models.User existing = db.getLocalAccountByEmail(cleanEmail);
            if (existing != null && existing.role != null && !existing.role.trim().isEmpty()) {
                new SessionPrefs(ctx).saveUser(existing);
                MAIN.post(() -> cb.onResult(false, existing, "Signed in with Google (" + cleanEmail + ")"));
                return;
            }

            // 3. First-time Google user on this device -> ask Owner / Driver role
            Models.User pending = new Models.User();
            pending.id = "google_" + cleanEmail.hashCode();
            pending.email = cleanEmail;
            pending.name = formatNameFromEmail(cleanEmail);
            pending.role = "";
            MAIN.post(() -> cb.onResult(true, pending, "Choose your Agri-App role to continue."));
        });
    }

    public static void completeGoogleProfile(Context ctx, String email, String name, String role, AuthCallback cb) {
        final String cleanEmail = email.trim().toLowerCase(Locale.US);
        EXECUTOR.execute(() -> {
            AgriLocalDb db = AgriLocalDb.getInstance(ctx);
            boolean provisioned = db.isProvisionedDriverEmail(cleanEmail);
            Models.User u = new Models.User();
            u.id = "google_" + cleanEmail.hashCode();
            u.email = cleanEmail;
            u.name = (name != null && !name.trim().isEmpty()) ? name.trim() : formatNameFromEmail(cleanEmail);
            u.isProvisionedDriver = provisioned;
            u.role = provisioned ? "Driver" : ("Owner".equalsIgnoreCase(role) ? "Owner" : "Driver");
            u.token = "google_native_token";
            db.saveLocalAccount(u, "");
            new SessionPrefs(ctx).saveUser(u);
            MAIN.post(() -> cb.onResult(true, u, "Welcome, " + u.name + "!"));
        });
    }

    private static String formatNameFromEmail(String email) {
        if (email == null || !email.contains("@")) return "Operator";
        String local = email.substring(0, email.indexOf('@')).replaceAll("[._-]+", " ").trim();
        if (local.isEmpty()) return "Operator";
        String[] parts = local.split("\\s+");
        StringBuilder sb = new StringBuilder();
        for (String p : parts) {
            if (p.isEmpty()) continue;
            if (sb.length() > 0) sb.append(" ");
            sb.append(Character.toUpperCase(p.charAt(0)));
            if (p.length() > 1) sb.append(p.substring(1));
        }
        return sb.length() > 0 ? sb.toString() : "Operator";
    }
    }

    // ── SAVE BILL (Offline SQLite immediately + background Cloud Sync) ──
    public static void saveOrUpdateBill(Context ctx, Models.Bill bill, boolean isUpdate, SyncCallback cb) {
        bill.pendingSync = true;
        AgriLocalDb db = AgriLocalDb.getInstance(ctx);
        db.upsertBill(bill);

        EXECUTOR.execute(() -> {
            try {
                JSONObject body = billToJson(bill);
                String targetId = (bill.remoteId != null && !bill.remoteId.trim().isEmpty())
                        ? bill.remoteId
                        : bill.billId;
                HttpResult res = isUpdate && targetId != null && !targetId.trim().isEmpty()
                        ? request("PUT", API_BASE + "/bills/" + java.net.URLEncoder.encode(targetId, "UTF-8"), body.toString(), null)
                        : request("POST", API_BASE + "/bills", body.toString(), null);

                if (res.code >= 200 && res.code < 300) {
                    JSONObject data = new JSONObject(res.body);
                    if (data.has("bill")) {
                        Models.Bill synced = parseBill(data.getJSONObject("bill"));
                        synced.localId = bill.localId;
                        synced.pendingSync = false;
                        db.upsertBill(synced);
                    } else {
                        bill.pendingSync = false;
                        db.upsertBill(bill);
                    }
                    if (cb != null) MAIN.post(() -> cb.onComplete(true, "Saved & synced to cloud!"));
                    return;
                }
            } catch (Exception ignored) {
            }
            if (cb != null) MAIN.post(() -> cb.onComplete(false, "Saved offline (will sync when online)"));
        });
    }

    public static void deleteBill(Context ctx, Models.Bill bill) {
        AgriLocalDb db = AgriLocalDb.getInstance(ctx);
        String id = bill.effectiveId();
        db.deleteBillByAnyId(bill.localId);
        db.deleteBillByAnyId(id);

        EXECUTOR.execute(() -> {
            try {
                if (id != null && !id.trim().isEmpty()) {
                    request("DELETE", API_BASE + "/bills/" + java.net.URLEncoder.encode(id, "UTF-8"), null, null);
                }
            } catch (Exception ignored) {
            }
        });
    }

    // ── SAVE DRIVER (Offline SQLite + Cloud Sync + Driver-Only login provisioning) ──
    public static void saveDriver(
            Context ctx,
            Models.Driver driver,
            boolean isEdit,
            boolean createLogin,
            String driverEmail,
            String driverPassword,
            String ownerEmail,
            SyncCallback cb
    ) {
        String cleanDriverEmail = driverEmail != null ? driverEmail.trim().toLowerCase(Locale.US) : "";
        driver.driverEmail = cleanDriverEmail;
        if (createLogin && !cleanDriverEmail.isEmpty()) {
            driver.hasLoginAccount = true;
        }
        driver.pendingSync = true;
        AgriLocalDb db = AgriLocalDb.getInstance(ctx);
        db.upsertDriver(driver);

        // Always enforce Driver-only offline login record too
        if (createLogin && !cleanDriverEmail.isEmpty()) {
            Models.User drvUser = new Models.User();
            drvUser.name = driver.name;
            drvUser.email = cleanDriverEmail;
            drvUser.role = "Driver";
            drvUser.isProvisionedDriver = true;
            drvUser.phone = driver.phone;
            drvUser.tractorModel = driver.assignedTractor;
            drvUser.licenseNumber = driver.licenseNumber;
            db.saveLocalAccount(drvUser, driverPassword != null ? driverPassword : "");
        }

        EXECUTOR.execute(() -> {
            try {
                JSONObject body = new JSONObject();
                body.put("name", driver.name);
                body.put("phone", driver.phone);
                body.put("licenseNumber", driver.licenseNumber);
                body.put("assignedTractor", driver.assignedTractor);
                body.put("experienceYears", driver.experienceYears);
                body.put("status", driver.status);
                body.put("address", driver.address);
                body.put("ownerEmail", ownerEmail != null ? ownerEmail : "");
                body.put("createLoginAccount", createLogin);
                body.put("driverEmail", cleanDriverEmail);
                if (driverPassword != null && !driverPassword.isEmpty()) {
                    body.put("driverPassword", driverPassword);
                }

                HttpResult res = isEdit && driver.remoteId != null && !driver.remoteId.trim().isEmpty()
                        ? request("PUT", API_BASE + "/drivers/" + java.net.URLEncoder.encode(driver.remoteId, "UTF-8"), body.toString(), null)
                        : request("POST", API_BASE + "/drivers", body.toString(), null);

                JSONObject data = new JSONObject(res.body);
                if (res.code >= 200 && res.code < 300 && data.has("driver")) {
                    Models.Driver synced = parseDriver(data.getJSONObject("driver"));
                    synced.localId = driver.localId;
                    synced.pendingSync = false;
                    db.upsertDriver(synced);
                    if (cb != null) MAIN.post(() -> cb.onComplete(true, data.optString("message", "Driver saved & synced!")));
                    return;
                } else if (res.code >= 400 && res.code < 500) {
                    if (cb != null) MAIN.post(() -> cb.onComplete(false, data.optString("message", "Validation error.")));
                    return;
                }
            } catch (Exception ignored) {
            }
            if (cb != null) MAIN.post(() -> cb.onComplete(false, "Saved offline on device (will sync when online)"));
        });
    }

    public static void deleteDriver(Context ctx, Models.Driver driver) {
        AgriLocalDb db = AgriLocalDb.getInstance(ctx);
        db.deleteDriverByAnyId(driver.localId);
        db.deleteDriverByAnyId(driver.remoteId);
        EXECUTOR.execute(() -> {
            try {
                if (driver.remoteId != null && !driver.remoteId.trim().isEmpty()) {
                    request("DELETE", API_BASE + "/drivers/" + java.net.URLEncoder.encode(driver.remoteId, "UTF-8"), null, null);
                }
            } catch (Exception ignored) {
            }
        });
    }

    // ── FULL SYNC WITH CLOUD (Push pending + Pull latest) ──
    public static void syncAll(Context ctx, Models.User currentUser, SyncCallback cb) {
        EXECUTOR.execute(() -> {
            if (!isNetworkAvailable(ctx)) {
                if (cb != null) {
                    MAIN.post(() -> cb.onComplete(false, "Offline mode — local SQLite ready"));
                }
                return;
            }
            AgriLocalDb db = AgriLocalDb.getInstance(ctx);
            boolean syncedAny = false;
            try {
                // 1. Push pending bills first
                List<Models.Bill> pending = db.getPendingSyncBills();
                for (Models.Bill pb : pending) {
                    JSONObject body = billToJson(pb);
                    boolean isUpdate = pb.remoteId != null && !pb.remoteId.trim().isEmpty();
                    HttpResult res = isUpdate
                            ? request("PUT", API_BASE + "/bills/" + java.net.URLEncoder.encode(pb.remoteId, "UTF-8"), body.toString(), null)
                            : request("POST", API_BASE + "/bills", body.toString(), null);
                    if (res.code >= 200 && res.code < 300) {
                        JSONObject data = new JSONObject(res.body);
                        if (data.has("bill")) {
                            Models.Bill synced = parseBill(data.getJSONObject("bill"));
                            synced.localId = pb.localId;
                            synced.pendingSync = false;
                            db.upsertBill(synced);
                        } else {
                            pb.pendingSync = false;
                            db.upsertBill(pb);
                        }
                        syncedAny = true;
                    }
                }

                // 2. Pull bills
                String billUrl = API_BASE + "/bills";
                if (currentUser != null && !currentUser.isOwner() && currentUser.name != null && !currentUser.name.trim().isEmpty()) {
                    billUrl += "?driverName=" + java.net.URLEncoder.encode(currentUser.name.trim(), "UTF-8");
                }
                HttpResult billsRes = request("GET", billUrl, null, null);
                if (billsRes.code >= 200 && billsRes.code < 300) {
                    JSONObject data = new JSONObject(billsRes.body);
                    JSONArray arr = data.optJSONArray("bills");
                    if (arr != null) {
                        List<Models.Bill> list = new ArrayList<>();
                        for (int i = 0; i < arr.length(); i++) {
                            list.add(parseBill(arr.getJSONObject(i)));
                        }
                        db.mergeCloudBills(list);
                        syncedAny = true;
                    }
                }

                // 3. Pull drivers
                HttpResult drvRes = request("GET", API_BASE + "/drivers", null, null);
                if (drvRes.code >= 200 && drvRes.code < 300) {
                    JSONObject data = new JSONObject(drvRes.body);
                    JSONArray arr = data.optJSONArray("drivers");
                    if (arr != null) {
                        List<Models.Driver> list = new ArrayList<>();
                        for (int i = 0; i < arr.length(); i++) {
                            list.add(parseDriver(arr.getJSONObject(i)));
                        }
                        db.mergeCloudDrivers(list);
                        syncedAny = true;
                    }
                }

                if (cb != null) {
                    final boolean finalSync = syncedAny;
                    MAIN.post(() -> cb.onComplete(true, finalSync ? "Synced with cloud!" : "Connected & up to date"));
                }
            } catch (Exception e) {
                if (cb != null) {
                    MAIN.post(() -> cb.onComplete(false, "Offline mode — local data ready"));
                }
            }
        });
    }

    // ── AI CHAT (Cloud when online, OfflineAgriAdvisor when offline) ──
    public static void askAi(Context ctx, String question, AiCallback cb) {
        askAi(ctx, question, null, null, null, null, cb);
    }

    public static void askAi(Context ctx, String question, String attachmentName, String attachmentDataUrl, String attachmentKind, String attachmentText, AiCallback cb) {
        EXECUTOR.execute(() -> {
            Models.User user = new SessionPrefs(ctx).getUser();
            String lang = new SessionPrefs(ctx).getLanguage();
            try {
                JSONObject req = new JSONObject();
                req.put("question", question);
                req.put("crop", "General Farm");
                req.put("soil", "Normal");
                req.put("implement", "Rotavator");
                req.put("language", "ta".equals(lang) ? "ta" : "en");
                req.put("history", new JSONArray());
                if (user != null) {
                    req.put("userId", user.email != null ? user.email : user.name);
                }
                if (attachmentName != null && !attachmentName.trim().isEmpty()) {
                    JSONObject att = new JSONObject();
                    att.put("name", attachmentName);
                    att.put("kind", attachmentKind != null ? attachmentKind : "image");
                    att.put("mimeType", "image".equals(attachmentKind) ? "image/jpeg" : "text/plain");
                    if (attachmentDataUrl != null) att.put("dataUrl", attachmentDataUrl);
                    if (attachmentText != null) att.put("textContent", attachmentText);
                    req.put("attachment", att);
                }

                HttpResult res = request("POST", AI_CHAT_URL, req.toString(), null);
                if (res.code >= 200 && res.code < 300) {
                    JSONObject data = new JSONObject(res.body);
                    if (data.optBoolean("success", false) && data.has("reply")) {
                        JSONObject r = data.getJSONObject("reply");
                        Models.ChatMessage reply = new Models.ChatMessage();
                        reply.isUser = false;
                        reply.question = question;
                        reply.answer = r.optString("answer", "");
                        reply.cost = r.optString("cost", "");
                        reply.warning = r.optString("warning", "");
                        reply.createdAtMs = System.currentTimeMillis();
                        JSONArray steps = r.optJSONArray("steps");
                        if (steps != null) {
                            for (int i = 0; i < steps.length(); i++) {
                                reply.steps.add(steps.optString(i));
                            }
                        }
                        AgriLocalDb.getInstance(ctx).insertChat(reply);
                        MAIN.post(() -> cb.onReply(reply, true));
                        return;
                    }
                }
            } catch (Exception ignored) {
                // Fallback cleanly to Offline Agri Advisor below
            }

            Models.ChatMessage offlineReply = OfflineAgriAdvisor.buildOfflineReply(question, attachmentName);
            offlineReply.question = question;
            AgriLocalDb.getInstance(ctx).insertChat(offlineReply);
            MAIN.post(() -> cb.onReply(offlineReply, false));
        });
    }

    // ── JSON HELPERS & HTTP ──
    private static Models.User parseUser(JSONObject o, String token) {
        Models.User u = new Models.User();
        u.id = o.optString("_id", o.optString("id", ""));
        u.name = o.optString("name", "");
        u.email = o.optString("email", "");
        u.isProvisionedDriver = o.optBoolean("isProvisionedDriver", false);
        u.role = u.isProvisionedDriver ? "Driver" : o.optString("role", "Driver");
        u.phone = o.optString("phone", "");
        u.tractorModel = o.optString("tractorModel", "");
        u.licenseNumber = o.optString("licenseNumber", "");
        u.token = token;
        return u;
    }

    private static Models.Bill parseBill(JSONObject o) {
        Models.Bill b = new Models.Bill();
        b.remoteId = o.optString("_id", o.optString("id", ""));
        b.billId = o.optString("billId", "");
        b.localId = !b.remoteId.isEmpty() ? b.remoteId : b.billId;
        b.customerName = o.optString("customerName", "");
        b.customerPhone = o.optString("customerPhone", "");
        b.driverName = o.optString("driverName", "");
        b.workType = o.optString("workType", "Rotavator");
        b.variant = o.optString("variant", "");
        b.durationSecs = o.optLong("durationSecs", 0);
        b.durationFormatted = o.optString("durationFormatted", "0h 00m");
        b.ratePerHour = o.optInt("ratePerHour", 900);
        b.totalAmount = o.optInt("totalAmount", 0);
        b.status = o.optString("status", "Pending");
        b.notes = o.optString("notes", "");
        b.season = o.optString("season", "");
        b.location = o.optString("location", "");
        b.date = o.optString("date", "");
        b.createdAtMs = System.currentTimeMillis();
        return b;
    }

    private static JSONObject billToJson(Models.Bill b) throws Exception {
        JSONObject o = new JSONObject();
        o.put("billId", b.billId);
        o.put("customerName", b.customerName);
        o.put("customerPhone", b.customerPhone);
        o.put("driverName", b.driverName);
        o.put("workType", b.workType);
        o.put("variant", b.variant);
        o.put("durationSecs", b.durationSecs);
        o.put("durationFormatted", b.durationFormatted);
        o.put("ratePerHour", b.ratePerHour);
        o.put("totalAmount", b.totalAmount);
        o.put("status", b.status);
        o.put("notes", b.notes);
        o.put("season", b.season);
        o.put("location", b.location);
        o.put("date", b.date);
        return o;
    }

    private static Models.Driver parseDriver(JSONObject o) {
        Models.Driver d = new Models.Driver();
        d.remoteId = o.optString("_id", o.optString("id", ""));
        d.localId = !d.remoteId.isEmpty() ? d.remoteId : "drv_" + System.nanoTime();
        d.name = o.optString("name", "");
        d.phone = o.optString("phone", "");
        d.licenseNumber = o.optString("licenseNumber", "");
        d.assignedTractor = o.optString("assignedTractor", "");
        d.experienceYears = o.optInt("experienceYears", 3);
        d.status = o.optString("status", "Available");
        d.address = o.optString("address", "");
        d.driverEmail = o.optString("driverEmail", "");
        d.hasLoginAccount = o.optBoolean("hasLoginAccount", false);
        d.totalTrips = o.optInt("totalTrips", 0);
        d.totalHours = o.optDouble("totalHours", 0);
        return d;
    }

    private static class HttpResult {
        int code;
        String body;
    }

    private static HttpResult request(String method, String urlStr, String jsonBody, String token) throws Exception {
        HttpURLConnection conn = null;
        try {
            conn = (HttpURLConnection) new URL(urlStr).openConnection();
            conn.setRequestMethod(method);
            conn.setConnectTimeout(9000);
            conn.setReadTimeout(12000);
            conn.setRequestProperty("Content-Type", "application/json");
            conn.setRequestProperty("Accept", "application/json");
            if (token != null && !token.trim().isEmpty()) {
                conn.setRequestProperty("Authorization", "Bearer " + token);
            }
            if (jsonBody != null) {
                conn.setDoOutput(true);
                try (OutputStream os = conn.getOutputStream()) {
                    os.write(jsonBody.getBytes(StandardCharsets.UTF_8));
                }
            }
            int code = conn.getResponseCode();
            InputStream is = (code >= 200 && code < 400) ? conn.getInputStream() : conn.getErrorStream();
            StringBuilder sb = new StringBuilder();
            if (is != null) {
                try (BufferedReader br = new BufferedReader(new InputStreamReader(is, StandardCharsets.UTF_8))) {
                    String line;
                    while ((line = br.readLine()) != null) {
                        sb.append(line);
                    }
                }
            }
            HttpResult res = new HttpResult();
            res.code = code;
            res.body = sb.toString();
            return res;
        } finally {
            if (conn != null) conn.disconnect();
        }
    }
}
