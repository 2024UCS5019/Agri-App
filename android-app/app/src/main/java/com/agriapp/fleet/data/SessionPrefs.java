package com.agriapp.fleet.data;

import android.content.Context;
import android.content.SharedPreferences;

import com.agriapp.fleet.model.Models;

import org.json.JSONObject;

public class SessionPrefs {
    private static final String PREF_NAME = "agri_native_prefs";
    private static final String KEY_USER = "user_json";
    private static final String KEY_TIMER = "timer_json";
    private static final String KEY_DARK = "dark_mode";
    private static final String KEY_LANG = "language";
    private static final String KEY_SERVICE_NAME = "service_name";
    private static final String KEY_SERVICE_TAGLINE = "service_tagline";
    private static final String KEY_HELPLINE = "helpline_phone";
    private static final String KEY_BASE_LOCATION = "base_location";
    private static final String KEY_GSTIN = "agri_gstin";
    private static final String KEY_THANK_NOTE = "thank_you_note";
    private static final String KEY_TRACTOR_MODEL = "tractor_model";
    private static final String KEY_TRACTOR_REG = "tractor_reg";
    private static final String KEY_ASSIGNED_DRIVER = "assigned_driver";
    private static final String KEY_MACHINE_STATUS = "machine_status";
    private static final String KEY_DEFAULT_RATE = "default_hourly_rate";
    private static final String KEY_DEFAULT_IMPLEMENT = "default_implement";
    private static final String KEY_INVOICE_PREFIX = "invoice_prefix";
    private static final String KEY_AUDIO_ALERT = "audio_alert_enabled";
    private static final String KEY_LAST_GOOGLE_EMAIL = "last_google_email";
    private static final String KEY_LAST_GOOGLE_NAME = "last_google_name";
    private static final String KEY_GOOGLE_ACCOUNTS_JSON = "known_google_accounts_json";

    private final SharedPreferences prefs;

    public SessionPrefs(Context ctx) {
        this.prefs = ctx.getApplicationContext().getSharedPreferences(PREF_NAME, Context.MODE_PRIVATE);
    }

    public void saveUser(Models.User user) {
        if (user == null) {
            prefs.edit().remove(KEY_USER).apply();
            return;
        }
        try {
            JSONObject obj = new JSONObject();
            obj.put("id", user.id);
            obj.put("name", user.name);
            obj.put("email", user.email);
            obj.put("role", user.role);
            obj.put("isProvisionedDriver", user.isProvisionedDriver);
            obj.put("phone", user.phone);
            obj.put("tractorModel", user.tractorModel);
            obj.put("licenseNumber", user.licenseNumber);
            obj.put("token", user.token);
            prefs.edit().putString(KEY_USER, obj.toString()).apply();
        } catch (Exception ignored) {
        }
    }

    public Models.User getUser() {
        String raw = prefs.getString(KEY_USER, null);
        if (raw == null || raw.trim().isEmpty()) return null;
        try {
            JSONObject obj = new JSONObject(raw);
            Models.User u = new Models.User();
            u.id = obj.optString("id", "");
            u.name = obj.optString("name", "");
            u.email = obj.optString("email", "");
            u.role = obj.optString("role", "Driver");
            u.isProvisionedDriver = obj.optBoolean("isProvisionedDriver", false);
            if (u.isProvisionedDriver) u.role = "Driver";
            u.phone = obj.optString("phone", "");
            u.tractorModel = obj.optString("tractorModel", "");
            u.licenseNumber = obj.optString("licenseNumber", "");
            u.token = obj.optString("token", "");
            return u;
        } catch (Exception e) {
            return null;
        }
    }

    public void logout() {
        prefs.edit().remove(KEY_USER).apply();
    }

    public void saveTimerState(Models.SessionTimerState state) {
        if (state == null) {
            prefs.edit().remove(KEY_TIMER).apply();
            return;
        }
        try {
            JSONObject obj = new JSONObject();
            obj.put("isRunning", state.isRunning);
            obj.put("startTimestampMs", state.startTimestampMs);
            obj.put("accumulatedSeconds", state.accumulatedSeconds);
            obj.put("previousDurationSecs", state.previousDurationSecs);
            obj.put("previousAmount", state.previousAmount);
            obj.put("previousDurationFormatted", state.previousDurationFormatted);
            obj.put("continuedFromBillId", state.continuedFromBillId);
            obj.put("continuedFromBillCode", state.continuedFromBillCode);
            obj.put("customerName", state.customerName);
            obj.put("customerPhone", state.customerPhone);
            obj.put("selectedWork", state.selectedWork);
            obj.put("selectedTines", state.selectedTines);
            obj.put("hourlyRate", state.hourlyRate);
            obj.put("season", state.season);
            obj.put("location", state.location);
            obj.put("driverName", state.driverName);
            obj.put("fieldNotes", state.fieldNotes);
            obj.put("paymentStatus", state.paymentStatus);
            obj.put("autoSms", state.autoSms);
            obj.put("manualHours", state.manualHours);
            obj.put("manualMins", state.manualMins);
            prefs.edit().putString(KEY_TIMER, obj.toString()).apply();
        } catch (Exception ignored) {
        }
    }

    public Models.SessionTimerState getTimerState() {
        String raw = prefs.getString(KEY_TIMER, null);
        if (raw == null || raw.trim().isEmpty()) return null;
        try {
            JSONObject obj = new JSONObject(raw);
            Models.SessionTimerState s = new Models.SessionTimerState();
            s.isRunning = obj.optBoolean("isRunning", false);
            s.startTimestampMs = obj.optLong("startTimestampMs", 0);
            s.accumulatedSeconds = obj.optLong("accumulatedSeconds", 0);
            s.previousDurationSecs = obj.optLong("previousDurationSecs", 0);
            s.previousAmount = obj.optInt("previousAmount", 0);
            s.previousDurationFormatted = obj.optString("previousDurationFormatted", "");
            s.continuedFromBillId = obj.optString("continuedFromBillId", "");
            s.continuedFromBillCode = obj.optString("continuedFromBillCode", "");
            s.customerName = obj.optString("customerName", "");
            s.customerPhone = obj.optString("customerPhone", "");
            s.selectedWork = obj.optString("selectedWork", "Rotavator");
            s.selectedTines = obj.optString("selectedTines", "9");
            s.hourlyRate = obj.optInt("hourlyRate", 900);
            s.season = obj.optString("season", "Samba (Main Season)");
            s.location = obj.optString("location", "");
            s.driverName = obj.optString("driverName", "");
            s.fieldNotes = obj.optString("fieldNotes", "");
            s.paymentStatus = obj.optString("paymentStatus", "Pending");
            s.autoSms = obj.optBoolean("autoSms", true);
            s.manualHours = obj.optString("manualHours", "");
            s.manualMins = obj.optString("manualMins", "");
            return s;
        } catch (Exception e) {
            return null;
        }
    }

    public void clearTimerState() {
        prefs.edit().remove(KEY_TIMER).apply();
    }

    public boolean isDarkMode() {
        return prefs.getBoolean(KEY_DARK, false);
    }

    public void setDarkMode(boolean dark) {
        prefs.edit().putBoolean(KEY_DARK, dark).apply();
    }

    public String getLanguage() {
        return prefs.getString(KEY_LANG, "en");
    }

    public void setLanguage(String lang) {
        prefs.edit().putString(KEY_LANG, lang).apply();
    }

    public String getServiceName() {
        return prefs.getString(KEY_SERVICE_NAME, "Agri-App Tractor Fleet");
    }

    public void setServiceName(String name) {
        prefs.edit().putString(KEY_SERVICE_NAME, name).apply();
    }

    public String getTractorModel() {
        return prefs.getString(KEY_TRACTOR_MODEL, "");
    }

    public String getTractorReg() {
        return prefs.getString(KEY_TRACTOR_REG, "");
    }

    public void setTractorConfig(String model, String reg) {
        prefs.edit().putString(KEY_TRACTOR_MODEL, model).putString(KEY_TRACTOR_REG, reg).apply();
    }

    public String getAssignedDriver() {
        return prefs.getString(KEY_ASSIGNED_DRIVER, "");
    }

    public String getMachineStatus() {
        return prefs.getString(KEY_MACHINE_STATUS, "Active");
    }

    public void setTractorFleetFull(String reg, String model, String driver, String status) {
        prefs.edit()
                .putString(KEY_TRACTOR_REG, reg)
                .putString(KEY_TRACTOR_MODEL, model)
                .putString(KEY_ASSIGNED_DRIVER, driver)
                .putString(KEY_MACHINE_STATUS, status)
                .apply();
    }

    public String getServiceTagline() {
        return prefs.getString(KEY_SERVICE_TAGLINE, "Agricultural Machinery, Cultivation & Harvest Operations");
    }

    public String getHelplinePhone() {
        return prefs.getString(KEY_HELPLINE, "");
    }

    public String getBaseLocation() {
        return prefs.getString(KEY_BASE_LOCATION, "");
    }

    public String getGstin() {
        return prefs.getString(KEY_GSTIN, "");
    }

    public String getThankYouNote() {
        return prefs.getString(KEY_THANK_NOTE, "Thank you for partnering with our Tractor Fleet! Official digital invoice and field service record.");
    }

    public void setBranding(String serviceName, String tagline, String helpline, String location, String gstin, String thankNote) {
        prefs.edit()
                .putString(KEY_SERVICE_NAME, serviceName)
                .putString(KEY_SERVICE_TAGLINE, tagline)
                .putString(KEY_HELPLINE, helpline)
                .putString(KEY_BASE_LOCATION, location)
                .putString(KEY_GSTIN, gstin)
                .putString(KEY_THANK_NOTE, thankNote)
                .apply();
    }

    public int getDefaultRate() {
        return prefs.getInt(KEY_DEFAULT_RATE, 900);
    }

    public String getDefaultImplement() {
        return prefs.getString(KEY_DEFAULT_IMPLEMENT, "Rotavator");
    }

    public String getInvoicePrefix() {
        String p = prefs.getString(KEY_INVOICE_PREFIX, "INV-");
        return (p == null || p.trim().isEmpty()) ? "INV-" : p.trim();
    }

    public boolean isAudioAlertEnabled() {
        return prefs.getBoolean(KEY_AUDIO_ALERT, true);
    }

    public void setBillingDefaults(int rate, String implementName, String prefix, boolean audioAlert) {
        prefs.edit()
                .putInt(KEY_DEFAULT_RATE, Math.max(100, rate))
                .putString(KEY_DEFAULT_IMPLEMENT, implementName)
                .putString(KEY_INVOICE_PREFIX, (prefix == null || prefix.trim().isEmpty()) ? "INV-" : prefix.trim())
                .putBoolean(KEY_AUDIO_ALERT, audioAlert)
                .apply();
    }

    public String getLastGoogleEmail() {
        return prefs.getString(KEY_LAST_GOOGLE_EMAIL, "");
    }

    public String getLastGoogleName() {
        return prefs.getString(KEY_LAST_GOOGLE_NAME, "");
    }

    public void saveGoogleHint(String email, String name) {
        if (email == null || email.trim().isEmpty()) return;
        String cleanEmail = email.trim();
        String cleanName = (name != null && !name.trim().isEmpty()) ? name.trim() : cleanEmail.split("@")[0];
        try {
            JSONObject map = new JSONObject(prefs.getString(KEY_GOOGLE_ACCOUNTS_JSON, "{}"));
            map.put(cleanEmail, cleanName);
            prefs.edit()
                    .putString(KEY_LAST_GOOGLE_EMAIL, cleanEmail)
                    .putString(KEY_LAST_GOOGLE_NAME, cleanName)
                    .putString(KEY_GOOGLE_ACCOUNTS_JSON, map.toString())
                    .apply();
        } catch (Exception ignored) {
            prefs.edit()
                    .putString(KEY_LAST_GOOGLE_EMAIL, cleanEmail)
                    .putString(KEY_LAST_GOOGLE_NAME, cleanName)
                    .apply();
        }
    }

    public JSONObject getKnownGoogleAccounts() {
        try {
            return new JSONObject(prefs.getString(KEY_GOOGLE_ACCOUNTS_JSON, "{}"));
        } catch (Exception e) {
            return new JSONObject();
        }
    }
}
