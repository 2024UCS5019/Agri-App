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
    private static final String KEY_TRACTOR_MODEL = "tractor_model";
    private static final String KEY_TRACTOR_REG = "tractor_reg";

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
}
