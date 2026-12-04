package com.agriapp.fleet;

import android.content.Intent;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.MenuItem;
import android.view.View;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.ImageButton;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

import androidx.activity.OnBackPressedCallback;
import androidx.appcompat.app.AppCompatActivity;
import androidx.appcompat.app.AppCompatDelegate;
import androidx.core.view.GravityCompat;
import androidx.drawerlayout.widget.DrawerLayout;
import androidx.fragment.app.Fragment;

import com.agriapp.fleet.data.AgriCloudSync;
import com.agriapp.fleet.data.SessionPrefs;
import com.agriapp.fleet.model.Models;
import com.agriapp.fleet.ui.AiChatFragment;
import com.agriapp.fleet.ui.AnalyticsFragment;
import com.agriapp.fleet.ui.DriversFragment;
import com.agriapp.fleet.ui.LoginActivity;
import com.agriapp.fleet.ui.ManualBillFragment;
import com.agriapp.fleet.ui.NewBillFragment;
import com.agriapp.fleet.ui.SettingsFragment;
import com.agriapp.fleet.ui.WorkHistoryFragment;
import com.agriapp.fleet.util.FormatUtils;
import com.google.android.material.navigation.NavigationView;

public class MainActivity extends AppCompatActivity {

    private DrawerLayout drawerLayout;
    private NavigationView navigationView;
    private TextView tvTopTitle, tvSyncBadge, tvHudTitle, tvHudSubtitle;
    private LinearLayout hudBanner;

    private SessionPrefs prefs;
    private Models.User currentUser;
    private int currentNavId = R.id.nav_new_bill;

    private final Handler hudHandler = new Handler(Looper.getMainLooper());
    private final Runnable hudTicker = new Runnable() {
        @Override
        public void run() {
            refreshTimerHud();
            hudHandler.postDelayed(this, 1000L);
        }
    };

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        prefs = new SessionPrefs(this);
        AppCompatDelegate.setDefaultNightMode(
                prefs.isDarkMode() ? AppCompatDelegate.MODE_NIGHT_YES : AppCompatDelegate.MODE_NIGHT_NO
        );
        super.onCreate(savedInstanceState);
        // Explicitly allow screenshots on all dashboard screens
        getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SECURE);

        currentUser = prefs.getUser();
        if (currentUser == null || currentUser.email == null || currentUser.email.trim().isEmpty()) {
            startActivity(new Intent(this, LoginActivity.class));
            finish();
            return;
        }

        setContentView(R.layout.activity_main);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
            getWindow().setStatusBarColor(getResources().getColor(R.color.brand_green));
        }

        drawerLayout = findViewById(R.id.drawerLayout);
        navigationView = findViewById(R.id.navigationView);
        tvTopTitle = findViewById(R.id.tvTopTitle);
        tvSyncBadge = findViewById(R.id.tvSyncBadge);
        hudBanner = findViewById(R.id.hudBanner);
        tvHudTitle = findViewById(R.id.tvHudTitle);
        tvHudSubtitle = findViewById(R.id.tvHudSubtitle);

        ImageButton btnOpenDrawer = findViewById(R.id.btnOpenDrawer);
        btnOpenDrawer.setOnClickListener(v -> drawerLayout.openDrawer(GravityCompat.START));

        Button btnHudOpenBill = findViewById(R.id.btnHudOpenBill);
        btnHudOpenBill.setOnClickListener(v -> selectNavItem(R.id.nav_new_bill));

        tvSyncBadge.setOnClickListener(v -> triggerCloudSync(true));

        setupDrawerHeaderAndPermissions();
        setupNavigationMenu();
        setupBackNavigation();

        if (savedInstanceState == null) {
            selectNavItem(R.id.nav_new_bill);
        }

        triggerCloudSync(false);
    }

    @Override
    protected void onResume() {
        super.onResume();
        getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SECURE);
        hudHandler.removeCallbacks(hudTicker);
        hudHandler.post(hudTicker);
    }

    @Override
    protected void onPause() {
        super.onPause();
        hudHandler.removeCallbacks(hudTicker);
    }

    private void setupDrawerHeaderAndPermissions() {
        View header = navigationView.getHeaderView(0);
        if (header != null && currentUser != null) {
            TextView tvName = header.findViewById(R.id.navHeaderName);
            TextView tvRole = header.findViewById(R.id.navHeaderRole);
            tvName.setText(currentUser.name != null && !currentUser.name.isEmpty() ? currentUser.name : "Operator");
            tvRole.setText(currentUser.isOwner() ? "Tractor Owner • Offline + Sync" : "Tractor Driver • Offline + Sync");
        }

        // Provisioned drivers & drivers can NEVER see Manage Drivers
        MenuItem driversItem = navigationView.getMenu().findItem(R.id.nav_manage_drivers);
        if (driversItem != null) {
            driversItem.setVisible(currentUser != null && currentUser.isOwner());
        }
    }

    private void setupNavigationMenu() {
        navigationView.setNavigationItemSelectedListener(item -> {
            drawerLayout.closeDrawer(GravityCompat.START);
            selectNavItem(item.getItemId());
            return true;
        });
    }

    public void selectNavItem(int navId) {
        currentNavId = navId;
        navigationView.setCheckedItem(navId);

        Fragment fragment;
        String title;
        if (navId == R.id.nav_manual_bill) {
            fragment = new ManualBillFragment();
            title = "Manual Bill";
        } else if (navId == R.id.nav_work_history) {
            fragment = new WorkHistoryFragment();
            title = "Work History";
        } else if (navId == R.id.nav_analytics) {
            fragment = new AnalyticsFragment();
            title = "Analytics & Summary";
        } else if (navId == R.id.nav_manage_drivers && currentUser != null && currentUser.isOwner()) {
            fragment = new DriversFragment();
            title = "Manage Drivers";
        } else if (navId == R.id.nav_ai_chat) {
            fragment = new AiChatFragment();
            title = "AI Chat Advisor";
        } else if (navId == R.id.nav_settings) {
            fragment = new SettingsFragment();
            title = "Profile & Settings";
        } else {
            currentNavId = R.id.nav_new_bill;
            fragment = new NewBillFragment();
            title = "New Bill & Timer";
        }

        tvTopTitle.setText("🚜 " + title);
        getSupportFragmentManager()
                .beginTransaction()
                .replace(R.id.fragmentContainer, fragment)
                .commit();
        refreshTimerHud();
    }

    public void refreshTimerHud() {
        Models.SessionTimerState s = prefs.getTimerState();
        if (s != null && (s.isRunning || s.computeLiveCurrentSeconds() > 0) && currentNavId != R.id.nav_new_bill) {
            long currSecs = s.computeLiveCurrentSeconds();
            long combinedSecs = s.previousDurationSecs + currSecs;
            int currAmt = FormatUtils.calculateAmount(currSecs, s.hourlyRate);
            int combinedAmt = s.previousAmount + currAmt;
            tvHudTitle.setText(s.isRunning
                    ? "LIVE: " + s.selectedWork + " • " + s.customerName
                    : "PAUSED: " + s.selectedWork + " • " + s.customerName);
            tvHudSubtitle.setText(FormatUtils.formatDigitalTime(combinedSecs) + " • " + FormatUtils.formatCurrency(combinedAmt));
            hudBanner.setVisibility(View.VISIBLE);
        } else {
            hudBanner.setVisibility(View.GONE);
        }
    }

    /**
     * Loads a previous bill into New Bill with manual Start Work and Previous + Current = Total tracking.
     */
    public void continueWorkOnBill(Models.Bill bill) {
        if (bill == null) return;
        Models.SessionTimerState existing = prefs.getTimerState();
        if (existing != null && existing.isRunning && existing.customerName != null
                && !existing.customerName.equalsIgnoreCase(bill.customerName)) {
            Toast.makeText(this, "Paused previous running session and loaded " + bill.customerName, Toast.LENGTH_SHORT).show();
        }

        Models.SessionTimerState next = new Models.SessionTimerState();
        next.isRunning = false; // Manual start required as requested
        next.startTimestampMs = 0;
        next.accumulatedSeconds = 0; // Current work starts at 00:00:00
        next.previousDurationSecs = bill.durationSecs;
        next.previousAmount = bill.totalAmount;
        next.previousDurationFormatted = (bill.durationFormatted != null && !bill.durationFormatted.isEmpty())
                ? bill.durationFormatted
                : FormatUtils.formatBillDuration(bill.durationSecs);
        next.continuedFromBillId = bill.effectiveId();
        next.continuedFromBillCode = bill.billId;
        next.customerName = bill.customerName;
        next.customerPhone = bill.customerPhone;
        String rawWork = bill.workType != null ? bill.workType : "Rotavator";
        if (rawWork.toLowerCase().contains("spring")) {
            next.selectedWork = "Spring Cultivator";
            if (rawWork.contains("5")) next.selectedTines = "5";
            else if (rawWork.contains("13")) next.selectedTines = "13";
            else next.selectedTines = "9";
        } else {
            next.selectedWork = rawWork;
        }
        next.hourlyRate = bill.ratePerHour > 0 ? bill.ratePerHour : 900;
        next.season = (bill.season != null && !bill.season.isEmpty()) ? bill.season : "Samba (Main Season)";
        next.location = bill.location != null ? bill.location : "";
        next.driverName = (bill.driverName != null && !bill.driverName.isEmpty()) ? bill.driverName : currentUser.name;
        next.fieldNotes = bill.notes != null ? bill.notes : "";
        next.paymentStatus = "Paid".equalsIgnoreCase(bill.status) ? "Paid" : "Pending";
        next.autoSms = true;

        prefs.saveTimerState(next);
        Toast.makeText(this, "Loaded Previous (" + next.previousDurationFormatted + " • "
                + FormatUtils.formatCurrency(next.previousAmount) + "). Press Start Work when ready!", Toast.LENGTH_LONG).show();
        selectNavItem(R.id.nav_new_bill);
    }

    public void triggerCloudSync(boolean showToast) {
        tvSyncBadge.setText("Syncing...");
        AgriCloudSync.syncAll(this, currentUser, (onlineSynced, msg) -> {
            tvSyncBadge.setText(onlineSynced ? "Cloud Synced" : "Offline Mode");
            if (showToast) {
                Toast.makeText(this, msg, Toast.LENGTH_SHORT).show();
            }
            // Refresh current fragment if it supports reloading
            Fragment f = getSupportFragmentManager().findFragmentById(R.id.fragmentContainer);
            if (f instanceof WorkHistoryFragment) ((WorkHistoryFragment) f).reload();
            else if (f instanceof AnalyticsFragment) ((AnalyticsFragment) f).reload();
            else if (f instanceof DriversFragment) ((DriversFragment) f).reload();
        });
    }

    public Models.User getCurrentUser() {
        return currentUser;
    }

    public void reloadUserAndHeader() {
        currentUser = prefs.getUser();
        setupDrawerHeaderAndPermissions();
    }

    public void logoutAndReturnToLogin() {
        prefs.logout();
        startActivity(new Intent(this, LoginActivity.class));
        finish();
    }

    private void setupBackNavigation() {
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (drawerLayout.isDrawerOpen(GravityCompat.START)) {
                    drawerLayout.closeDrawer(GravityCompat.START);
                } else if (currentNavId != R.id.nav_new_bill) {
                    selectNavItem(R.id.nav_new_bill);
                } else {
                    setEnabled(false);
                    MainActivity.super.onBackPressed();
                }
            }
        });
    }
}
