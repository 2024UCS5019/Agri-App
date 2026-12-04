package com.agriapp.fleet.data;

import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.database.sqlite.SQLiteOpenHelper;

import com.agriapp.fleet.model.Models;

import org.json.JSONArray;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

public class AgriLocalDb extends SQLiteOpenHelper {

    private static final String DB_NAME = "agri_fleet_offline.db";
    private static final int DB_VERSION = 1;

    private static AgriLocalDb instance;

    public static synchronized AgriLocalDb getInstance(Context ctx) {
        if (instance == null) {
            instance = new AgriLocalDb(ctx.getApplicationContext());
        }
        return instance;
    }

    private AgriLocalDb(Context context) {
        super(context, DB_NAME, null, DB_VERSION);
        setWriteAheadLoggingEnabled(true);
    }

    @Override
    public void onCreate(SQLiteDatabase db) {
        // Strictly empty tables on fresh install — zero starter/demo data
        db.execSQL("CREATE TABLE IF NOT EXISTS bills (" +
                "local_id TEXT PRIMARY KEY," +
                "remote_id TEXT," +
                "bill_id TEXT," +
                "customer_name TEXT," +
                "customer_phone TEXT," +
                "driver_name TEXT," +
                "work_type TEXT," +
                "variant TEXT," +
                "duration_secs INTEGER," +
                "duration_formatted TEXT," +
                "rate_per_hour INTEGER," +
                "total_amount INTEGER," +
                "status TEXT," +
                "notes TEXT," +
                "season TEXT," +
                "location TEXT," +
                "date TEXT," +
                "pending_sync INTEGER," +
                "created_at_ms INTEGER" +
                ")");

        db.execSQL("CREATE TABLE IF NOT EXISTS drivers (" +
                "local_id TEXT PRIMARY KEY," +
                "remote_id TEXT," +
                "name TEXT," +
                "phone TEXT," +
                "license_number TEXT," +
                "assigned_tractor TEXT," +
                "experience_years INTEGER," +
                "status TEXT," +
                "address TEXT," +
                "driver_email TEXT," +
                "has_login_account INTEGER," +
                "total_trips INTEGER," +
                "total_hours REAL," +
                "pending_sync INTEGER" +
                ")");

        db.execSQL("CREATE TABLE IF NOT EXISTS local_accounts (" +
                "email TEXT PRIMARY KEY," +
                "name TEXT," +
                "password TEXT," +
                "role TEXT," +
                "is_provisioned_driver INTEGER," +
                "phone TEXT," +
                "tractor_model TEXT," +
                "license_number TEXT" +
                ")");

        db.execSQL("CREATE TABLE IF NOT EXISTS ai_chats (" +
                "id TEXT PRIMARY KEY," +
                "is_user INTEGER," +
                "question TEXT," +
                "answer TEXT," +
                "steps_json TEXT," +
                "cost TEXT," +
                "warning TEXT," +
                "attachment_name TEXT," +
                "created_at_ms INTEGER" +
                ")");

        db.execSQL("CREATE TABLE IF NOT EXISTS work_notes (" +
                "id TEXT PRIMARY KEY," +
                "question TEXT," +
                "answer TEXT," +
                "cost TEXT," +
                "created_at_ms INTEGER" +
                ")");

        db.execSQL("CREATE INDEX IF NOT EXISTS idx_bills_created ON bills(created_at_ms DESC)");
        db.execSQL("CREATE INDEX IF NOT EXISTS idx_bills_bill_id ON bills(bill_id)");
        db.execSQL("CREATE INDEX IF NOT EXISTS idx_drivers_email ON drivers(driver_email)");
    }

    @Override
    public void onUpgrade(SQLiteDatabase db, int oldVersion, int newVersion) {
        // Keep data safe across upgrades
    }

    // ── BILLS ──
    public synchronized void upsertBill(Models.Bill b) {
        SQLiteDatabase db = getWritableDatabase();
        ContentValues cv = new ContentValues();
        if (b.localId == null || b.localId.trim().isEmpty()) {
            b.localId = (b.remoteId != null && !b.remoteId.trim().isEmpty())
                    ? b.remoteId
                    : "bill_" + System.currentTimeMillis();
        }
        cv.put("local_id", b.localId);
        cv.put("remote_id", b.remoteId != null ? b.remoteId : "");
        cv.put("bill_id", b.billId != null ? b.billId : "");
        cv.put("customer_name", b.customerName != null ? b.customerName : "");
        cv.put("customer_phone", b.customerPhone != null ? b.customerPhone : "");
        cv.put("driver_name", b.driverName != null ? b.driverName : "");
        cv.put("work_type", b.workType != null ? b.workType : "Rotavator");
        cv.put("variant", b.variant != null ? b.variant : "");
        cv.put("duration_secs", b.durationSecs);
        cv.put("duration_formatted", b.durationFormatted != null ? b.durationFormatted : "0h 00m");
        cv.put("rate_per_hour", b.ratePerHour);
        cv.put("total_amount", b.totalAmount);
        cv.put("status", "Paid".equalsIgnoreCase(b.status) ? "Paid" : "Pending");
        cv.put("notes", b.notes != null ? b.notes : "");
        cv.put("season", b.season != null ? b.season : "");
        cv.put("location", b.location != null ? b.location : "");
        cv.put("date", b.date != null ? b.date : "");
        cv.put("pending_sync", b.pendingSync ? 1 : 0);
        cv.put("created_at_ms", b.createdAtMs > 0 ? b.createdAtMs : System.currentTimeMillis());

        db.insertWithOnConflict("bills", null, cv, SQLiteDatabase.CONFLICT_REPLACE);
    }

    public synchronized List<Models.Bill> getBills(String driverFilterName) {
        List<Models.Bill> list = new ArrayList<>();
        SQLiteDatabase db = getReadableDatabase();
        Cursor c = db.rawQuery("SELECT * FROM bills ORDER BY created_at_ms DESC", null);
        String filterLower = driverFilterName != null ? driverFilterName.trim().toLowerCase(Locale.US) : "";
        try {
            while (c.moveToNext()) {
                Models.Bill b = cursorToBill(c);
                if (!filterLower.isEmpty()) {
                    String bd = (b.driverName != null ? b.driverName : "").trim().toLowerCase(Locale.US);
                    if (!bd.contains(filterLower) && !filterLower.contains(bd)) {
                        continue;
                    }
                }
                list.add(b);
            }
        } finally {
            c.close();
        }
        return list;
    }

    public synchronized List<Models.Bill> getPendingSyncBills() {
        List<Models.Bill> list = new ArrayList<>();
        SQLiteDatabase db = getReadableDatabase();
        Cursor c = db.rawQuery("SELECT * FROM bills WHERE pending_sync = 1 ORDER BY created_at_ms ASC", null);
        try {
            while (c.moveToNext()) {
                list.add(cursorToBill(c));
            }
        } finally {
            c.close();
        }
        return list;
    }

    public synchronized void deleteBillByAnyId(String anyId) {
        if (anyId == null || anyId.trim().isEmpty()) return;
        SQLiteDatabase db = getWritableDatabase();
        db.delete("bills", "local_id = ? OR remote_id = ? OR bill_id = ?", new String[]{anyId, anyId, anyId});
    }

    public synchronized void mergeCloudBills(List<Models.Bill> cloudBills) {
        if (cloudBills == null) return;
        SQLiteDatabase db = getWritableDatabase();
        db.beginTransaction();
        try {
            for (Models.Bill cb : cloudBills) {
                // Match existing row by remote_id or bill_id to prevent duplicates
                Cursor c = db.rawQuery(
                        "SELECT local_id, pending_sync FROM bills WHERE (remote_id = ? AND remote_id != '') OR (bill_id = ? AND bill_id != '') LIMIT 1",
                        new String[]{cb.remoteId != null ? cb.remoteId : "", cb.billId != null ? cb.billId : ""}
                );
                boolean skipOverwrite = false;
                try {
                    if (c.moveToFirst()) {
                        cb.localId = c.getString(0);
                        if (c.getInt(1) == 1) skipOverwrite = true; // Preserve unpushed offline changes
                    }
                } finally {
                    c.close();
                }
                if (skipOverwrite) continue;

                cb.pendingSync = false;
                if (cb.localId == null || cb.localId.isEmpty()) {
                    cb.localId = (cb.remoteId != null && !cb.remoteId.isEmpty()) ? cb.remoteId : cb.billId;
                }
                upsertBill(cb);
            }
            db.setTransactionSuccessful();
        } finally {
            db.endTransaction();
        }
    }

    private Models.Bill cursorToBill(Cursor c) {
        Models.Bill b = new Models.Bill();
        b.localId = c.getString(c.getColumnIndexOrThrow("local_id"));
        b.remoteId = c.getString(c.getColumnIndexOrThrow("remote_id"));
        b.billId = c.getString(c.getColumnIndexOrThrow("bill_id"));
        b.customerName = c.getString(c.getColumnIndexOrThrow("customer_name"));
        b.customerPhone = c.getString(c.getColumnIndexOrThrow("customer_phone"));
        b.driverName = c.getString(c.getColumnIndexOrThrow("driver_name"));
        b.workType = c.getString(c.getColumnIndexOrThrow("work_type"));
        b.variant = c.getString(c.getColumnIndexOrThrow("variant"));
        b.durationSecs = c.getLong(c.getColumnIndexOrThrow("duration_secs"));
        b.durationFormatted = c.getString(c.getColumnIndexOrThrow("duration_formatted"));
        b.ratePerHour = c.getInt(c.getColumnIndexOrThrow("rate_per_hour"));
        b.totalAmount = c.getInt(c.getColumnIndexOrThrow("total_amount"));
        b.status = c.getString(c.getColumnIndexOrThrow("status"));
        b.notes = c.getString(c.getColumnIndexOrThrow("notes"));
        b.season = c.getString(c.getColumnIndexOrThrow("season"));
        b.location = c.getString(c.getColumnIndexOrThrow("location"));
        b.date = c.getString(c.getColumnIndexOrThrow("date"));
        b.pendingSync = c.getInt(c.getColumnIndexOrThrow("pending_sync")) == 1;
        b.createdAtMs = c.getLong(c.getColumnIndexOrThrow("created_at_ms"));
        return b;
    }

    // ── DRIVERS ──
    public synchronized void upsertDriver(Models.Driver d) {
        SQLiteDatabase db = getWritableDatabase();
        ContentValues cv = new ContentValues();
        if (d.localId == null || d.localId.trim().isEmpty()) {
            d.localId = (d.remoteId != null && !d.remoteId.trim().isEmpty())
                    ? d.remoteId
                    : "drv_" + System.currentTimeMillis();
        }
        cv.put("local_id", d.localId);
        cv.put("remote_id", d.remoteId != null ? d.remoteId : "");
        cv.put("name", d.name != null ? d.name : "");
        cv.put("phone", d.phone != null ? d.phone : "");
        cv.put("license_number", d.licenseNumber != null ? d.licenseNumber : "");
        cv.put("assigned_tractor", d.assignedTractor != null ? d.assignedTractor : "");
        cv.put("experience_years", d.experienceYears);
        cv.put("status", d.status != null ? d.status : "Available");
        cv.put("address", d.address != null ? d.address : "");
        cv.put("driver_email", d.driverEmail != null ? d.driverEmail.trim().toLowerCase(Locale.US) : "");
        cv.put("has_login_account", d.hasLoginAccount ? 1 : 0);
        cv.put("total_trips", d.totalTrips);
        cv.put("total_hours", d.totalHours);
        cv.put("pending_sync", d.pendingSync ? 1 : 0);

        db.insertWithOnConflict("drivers", null, cv, SQLiteDatabase.CONFLICT_REPLACE);
    }

    public synchronized List<Models.Driver> getDrivers() {
        List<Models.Driver> list = new ArrayList<>();
        SQLiteDatabase db = getReadableDatabase();
        Cursor c = db.rawQuery("SELECT * FROM drivers ORDER BY rowid DESC", null);
        try {
            while (c.moveToNext()) {
                Models.Driver d = new Models.Driver();
                d.localId = c.getString(c.getColumnIndexOrThrow("local_id"));
                d.remoteId = c.getString(c.getColumnIndexOrThrow("remote_id"));
                d.name = c.getString(c.getColumnIndexOrThrow("name"));
                d.phone = c.getString(c.getColumnIndexOrThrow("phone"));
                d.licenseNumber = c.getString(c.getColumnIndexOrThrow("license_number"));
                d.assignedTractor = c.getString(c.getColumnIndexOrThrow("assigned_tractor"));
                d.experienceYears = c.getInt(c.getColumnIndexOrThrow("experience_years"));
                d.status = c.getString(c.getColumnIndexOrThrow("status"));
                d.address = c.getString(c.getColumnIndexOrThrow("address"));
                d.driverEmail = c.getString(c.getColumnIndexOrThrow("driver_email"));
                d.hasLoginAccount = c.getInt(c.getColumnIndexOrThrow("has_login_account")) == 1;
                d.totalTrips = c.getInt(c.getColumnIndexOrThrow("total_trips"));
                d.totalHours = c.getDouble(c.getColumnIndexOrThrow("total_hours"));
                d.pendingSync = c.getInt(c.getColumnIndexOrThrow("pending_sync")) == 1;
                list.add(d);
            }
        } finally {
            c.close();
        }
        return list;
    }

    public synchronized void deleteDriverByAnyId(String anyId) {
        if (anyId == null || anyId.trim().isEmpty()) return;
        SQLiteDatabase db = getWritableDatabase();
        db.delete("drivers", "local_id = ? OR remote_id = ?", new String[]{anyId, anyId});
    }

    public synchronized void mergeCloudDrivers(List<Models.Driver> cloudDrivers) {
        if (cloudDrivers == null) return;
        SQLiteDatabase db = getWritableDatabase();
        db.beginTransaction();
        try {
            for (Models.Driver d : cloudDrivers) {
                Cursor c = db.rawQuery(
                        "SELECT local_id, pending_sync FROM drivers WHERE remote_id = ? AND remote_id != '' LIMIT 1",
                        new String[]{d.remoteId != null ? d.remoteId : ""}
                );
                boolean skipOverwrite = false;
                try {
                    if (c.moveToFirst()) {
                        d.localId = c.getString(0);
                        if (c.getInt(1) == 1) skipOverwrite = true;
                    }
                } finally {
                    c.close();
                }
                if (skipOverwrite) continue;

                d.pendingSync = false;
                if (d.localId == null || d.localId.isEmpty()) {
                    d.localId = (d.remoteId != null && !d.remoteId.isEmpty()) ? d.remoteId : "drv_" + System.nanoTime();
                }
                upsertDriver(d);
            }
            db.setTransactionSuccessful();
        } finally {
            db.endTransaction();
        }
    }

    // ── LOCAL ACCOUNTS (Offline fallback + Driver-only enforcement) ──
    public synchronized void saveLocalAccount(Models.User user, String password) {
        if (user == null || user.email == null || user.email.trim().isEmpty()) return;
        String cleanEmail = user.email.trim().toLowerCase(Locale.US);
        SQLiteDatabase db = getWritableDatabase();

        // Never overwrite an existing saved password with empty string "" when updating profile or Google link
        String finalPassword = (password != null && !password.isEmpty()) ? password : "";
        if (finalPassword.isEmpty()) {
            Cursor c = db.rawQuery("SELECT password FROM local_accounts WHERE email = ? LIMIT 1", new String[]{cleanEmail});
            try {
                if (c.moveToFirst()) {
                    String existingPwd = c.getString(0);
                    if (existingPwd != null && !existingPwd.isEmpty()) {
                        finalPassword = existingPwd;
                    }
                }
            } finally {
                c.close();
            }
        }

        ContentValues cv = new ContentValues();
        cv.put("email", cleanEmail);
        cv.put("name", user.name != null ? user.name : "");
        cv.put("password", finalPassword);
        String role = user.isProvisionedDriver ? "Driver" : (user.role != null ? user.role : "Driver");
        cv.put("role", role);
        cv.put("is_provisioned_driver", user.isProvisionedDriver ? 1 : 0);
        cv.put("phone", user.phone != null ? user.phone : "");
        cv.put("tractor_model", user.tractorModel != null ? user.tractorModel : "");
        cv.put("license_number", user.licenseNumber != null ? user.licenseNumber : "");
        db.insertWithOnConflict("local_accounts", null, cv, SQLiteDatabase.CONFLICT_REPLACE);
    }

    public synchronized Models.User authenticateLocalAccount(String email, String password) {
        if (email == null || password == null || password.isEmpty()) return null;
        String cleanEmail = email.trim().toLowerCase(Locale.US);
        SQLiteDatabase db = getReadableDatabase();
        Cursor c = db.rawQuery("SELECT * FROM local_accounts WHERE email = ?", new String[]{cleanEmail});
        try {
            if (c.moveToFirst()) {
                String savedPwd = c.getString(c.getColumnIndexOrThrow("password"));
                if (savedPwd == null || savedPwd.isEmpty() || !password.equals(savedPwd)) return null;
                return cursorToLocalUser(c, cleanEmail);
            }
        } finally {
            c.close();
        }
        return null;
    }

    public synchronized Models.User getLocalAccountByEmail(String email) {
        if (email == null || email.trim().isEmpty()) return null;
        String cleanEmail = email.trim().toLowerCase(Locale.US);
        SQLiteDatabase db = getReadableDatabase();
        Cursor c = db.rawQuery("SELECT * FROM local_accounts WHERE email = ?", new String[]{cleanEmail});
        try {
            if (c.moveToFirst()) {
                return cursorToLocalUser(c, cleanEmail);
            }
        } finally {
            c.close();
        }
        return null;
    }

    public synchronized Models.Driver getProvisionedDriverByEmail(String email) {
        if (email == null || email.trim().isEmpty()) return null;
        String clean = email.trim().toLowerCase(Locale.US);
        SQLiteDatabase db = getReadableDatabase();
        Cursor c = db.rawQuery("SELECT * FROM drivers WHERE driver_email = ? LIMIT 1", new String[]{clean});
        try {
            if (c.moveToFirst()) {
                Models.Driver d = new Models.Driver();
                d.localId = c.getString(c.getColumnIndexOrThrow("local_id"));
                d.remoteId = c.getString(c.getColumnIndexOrThrow("remote_id"));
                d.name = c.getString(c.getColumnIndexOrThrow("name"));
                d.phone = c.getString(c.getColumnIndexOrThrow("phone"));
                d.licenseNumber = c.getString(c.getColumnIndexOrThrow("license_number"));
                d.assignedTractor = c.getString(c.getColumnIndexOrThrow("assigned_tractor"));
                d.driverEmail = c.getString(c.getColumnIndexOrThrow("driver_email"));
                return d;
            }
        } finally {
            c.close();
        }
        return null;
    }

    private Models.User cursorToLocalUser(Cursor c, String cleanEmail) {
        Models.User u = new Models.User();
        u.id = "loc_" + cleanEmail.hashCode();
        u.email = cleanEmail;
        u.name = c.getString(c.getColumnIndexOrThrow("name"));
        u.isProvisionedDriver = c.getInt(c.getColumnIndexOrThrow("is_provisioned_driver")) == 1;
        u.role = u.isProvisionedDriver ? "Driver" : c.getString(c.getColumnIndexOrThrow("role"));
        u.phone = c.getString(c.getColumnIndexOrThrow("phone"));
        u.tractorModel = c.getString(c.getColumnIndexOrThrow("tractor_model"));
        u.licenseNumber = c.getString(c.getColumnIndexOrThrow("license_number"));
        u.token = "local_offline_token";
        return u;
    }

    public synchronized boolean isProvisionedDriverEmail(String email) {
        if (email == null || email.trim().isEmpty()) return false;
        String clean = email.trim().toLowerCase(Locale.US);
        SQLiteDatabase db = getReadableDatabase();
        Cursor c = db.rawQuery("SELECT local_id FROM drivers WHERE driver_email = ? LIMIT 1", new String[]{clean});
        try {
            if (c.moveToFirst()) return true;
        } finally {
            c.close();
        }
        Cursor c2 = db.rawQuery("SELECT is_provisioned_driver FROM local_accounts WHERE email = ? LIMIT 1", new String[]{clean});
        try {
            if (c2.moveToFirst()) return c2.getInt(0) == 1;
        } finally {
            c2.close();
        }
        return false;
    }

    // ── AI CHAT & WORK NOTES ──
    public synchronized void insertChat(Models.ChatMessage msg) {
        SQLiteDatabase db = getWritableDatabase();
        ContentValues cv = new ContentValues();
        if (msg.id == null || msg.id.trim().isEmpty()) {
            msg.id = "chat_" + System.currentTimeMillis() + "_" + (msg.isUser ? "u" : "a");
        }
        cv.put("id", msg.id);
        cv.put("is_user", msg.isUser ? 1 : 0);
        cv.put("question", msg.question != null ? msg.question : "");
        cv.put("answer", msg.answer != null ? msg.answer : "");
        JSONArray arr = new JSONArray();
        if (msg.steps != null) {
            for (String s : msg.steps) arr.put(s);
        }
        cv.put("steps_json", arr.toString());
        cv.put("cost", msg.cost != null ? msg.cost : "");
        cv.put("warning", msg.warning != null ? msg.warning : "");
        cv.put("attachment_name", msg.attachmentName != null ? msg.attachmentName : "");
        cv.put("created_at_ms", msg.createdAtMs > 0 ? msg.createdAtMs : System.currentTimeMillis());
        db.insertWithOnConflict("ai_chats", null, cv, SQLiteDatabase.CONFLICT_REPLACE);
    }

    public synchronized List<Models.ChatMessage> getChats() {
        List<Models.ChatMessage> list = new ArrayList<>();
        SQLiteDatabase db = getReadableDatabase();
        Cursor c = db.rawQuery("SELECT * FROM ai_chats ORDER BY created_at_ms ASC", null);
        try {
            while (c.moveToNext()) {
                Models.ChatMessage m = new Models.ChatMessage();
                m.id = c.getString(c.getColumnIndexOrThrow("id"));
                m.isUser = c.getInt(c.getColumnIndexOrThrow("is_user")) == 1;
                m.question = c.getString(c.getColumnIndexOrThrow("question"));
                m.answer = c.getString(c.getColumnIndexOrThrow("answer"));
                m.cost = c.getString(c.getColumnIndexOrThrow("cost"));
                m.warning = c.getString(c.getColumnIndexOrThrow("warning"));
                m.attachmentName = c.getString(c.getColumnIndexOrThrow("attachment_name"));
                m.createdAtMs = c.getLong(c.getColumnIndexOrThrow("created_at_ms"));
                try {
                    JSONArray arr = new JSONArray(c.getString(c.getColumnIndexOrThrow("steps_json")));
                    for (int i = 0; i < arr.length(); i++) {
                        m.steps.add(arr.getString(i));
                    }
                } catch (Exception ignored) {
                }
                list.add(m);
            }
        } finally {
            c.close();
        }
        return list;
    }

    public synchronized void clearChats() {
        getWritableDatabase().delete("ai_chats", null, null);
    }

    public synchronized void insertWorkNote(Models.WorkNote note) {
        SQLiteDatabase db = getWritableDatabase();
        ContentValues cv = new ContentValues();
        if (note.id == null || note.id.trim().isEmpty()) {
            note.id = "note_" + System.currentTimeMillis();
        }
        cv.put("id", note.id);
        cv.put("question", note.question != null ? note.question : "");
        cv.put("answer", note.answer != null ? note.answer : "");
        cv.put("cost", note.cost != null ? note.cost : "");
        cv.put("created_at_ms", note.createdAtMs > 0 ? note.createdAtMs : System.currentTimeMillis());
        db.insertWithOnConflict("work_notes", null, cv, SQLiteDatabase.CONFLICT_REPLACE);
    }

    public synchronized List<Models.WorkNote> getWorkNotes() {
        List<Models.WorkNote> list = new ArrayList<>();
        SQLiteDatabase db = getReadableDatabase();
        Cursor c = db.rawQuery("SELECT * FROM work_notes ORDER BY created_at_ms DESC", null);
        try {
            while (c.moveToNext()) {
                Models.WorkNote n = new Models.WorkNote();
                n.id = c.getString(c.getColumnIndexOrThrow("id"));
                n.question = c.getString(c.getColumnIndexOrThrow("question"));
                n.answer = c.getString(c.getColumnIndexOrThrow("answer"));
                n.cost = c.getString(c.getColumnIndexOrThrow("cost"));
                n.createdAtMs = c.getLong(c.getColumnIndexOrThrow("created_at_ms"));
                list.add(n);
            }
        } finally {
            c.close();
        }
        return list;
    }
}
