package com.agriapp.fleet.ui;

import android.accounts.AccountManager;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.content.res.ColorStateList;
import android.os.Build;
import android.os.Bundle;
import android.text.InputType;
import android.util.Patterns;
import android.view.View;
import android.view.WindowManager;
import android.widget.ArrayAdapter;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.Spinner;
import android.widget.TextView;

import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.appcompat.app.AppCompatActivity;
import androidx.appcompat.app.AppCompatDelegate;
import androidx.core.content.ContextCompat;

import com.agriapp.fleet.MainActivity;
import com.agriapp.fleet.R;
import com.agriapp.fleet.data.AgriCloudSync;
import com.agriapp.fleet.data.SessionPrefs;
import com.agriapp.fleet.model.Models;
import com.agriapp.fleet.util.AppLang;

public class LoginActivity extends AppCompatActivity {

    private boolean isSignupMode = false;
    private SessionPrefs prefs;

    private Button btnTabSignIn, btnTabRegister, btnSubmitAuth, btnThemeToggle, btnLoginLang;
    private View btnContinueGoogle;
    private LinearLayout layoutSignupFields;
    private EditText etName, etPhone, etEmail, etPassword;
    private Spinner spinnerRole;
    private TextView tvStatus, tvTitle;

    private final ActivityResultLauncher<Intent> googleAccountPickerLauncher =
            registerForActivityResult(new ActivityResultContracts.StartActivityForResult(), result -> {
                if (result.getResultCode() == Activity.RESULT_OK && result.getData() != null) {
                    String email = result.getData().getStringExtra(AccountManager.KEY_ACCOUNT_NAME);
                    if (email != null && !email.trim().isEmpty()) {
                        handlePickedGoogleEmail(email.trim());
                    } else {
                        setAuthControlsEnabled(true);
                        showStatus("No Google account selected.", false);
                    }
                } else {
                    setAuthControlsEnabled(true);
                }
            });

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        prefs = new SessionPrefs(this);
        AppCompatDelegate.setDefaultNightMode(
                prefs.isDarkMode() ? AppCompatDelegate.MODE_NIGHT_YES : AppCompatDelegate.MODE_NIGHT_NO
        );
        super.onCreate(savedInstanceState);
        // Explicitly allow screenshots on login screen
        getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SECURE);

        // If user already signed in previously, enter dashboard immediately offline
        Models.User existing = prefs.getUser();
        if (existing != null && existing.email != null && !existing.email.trim().isEmpty()) {
            goToMain();
            return;
        }

        setContentView(R.layout.activity_login);

        btnTabSignIn = findViewById(R.id.btnTabSignIn);
        btnTabRegister = findViewById(R.id.btnTabRegister);
        btnSubmitAuth = findViewById(R.id.btnSubmitAuth);
        btnContinueGoogle = findViewById(R.id.btnContinueGoogle);
        btnThemeToggle = findViewById(R.id.btnLoginThemeToggle);
        btnLoginLang = findViewById(R.id.btnLoginLang);
        layoutSignupFields = findViewById(R.id.layoutSignupFields);
        etName = findViewById(R.id.etLoginName);
        etPhone = findViewById(R.id.etLoginPhone);
        etEmail = findViewById(R.id.etLoginEmail);
        etPassword = findViewById(R.id.etLoginPassword);
        spinnerRole = findViewById(R.id.spinnerRole);
        tvStatus = findViewById(R.id.tvLoginStatus);
        tvTitle = findViewById(R.id.tvLoginTitle);

        ArrayAdapter<String> roleAdapter = new ArrayAdapter<>(
                this,
                android.R.layout.simple_spinner_dropdown_item,
                new String[]{"Tractor Driver", "Tractor Owner"}
        );
        spinnerRole.setAdapter(roleAdapter);

        btnLoginLang.setText(AppLang.displayName(prefs.getLanguage()));
        btnLoginLang.setOnClickListener(v -> {
            String cur = prefs.getLanguage();
            String next = "en".equals(cur) ? "ta" : ("ta".equals(cur) ? "te" : ("te".equals(cur) ? "kn" : "en"));
            prefs.setLanguage(next);
            btnLoginLang.setText(AppLang.displayName(next));
            setMode(isSignupMode);
        });

        btnThemeToggle.setText(prefs.isDarkMode() ? "☀️ Light" : "🌙 Dark");
        btnThemeToggle.setOnClickListener(v -> {
            boolean nextDark = !prefs.isDarkMode();
            prefs.setDarkMode(nextDark);
            AppCompatDelegate.setDefaultNightMode(
                    nextDark ? AppCompatDelegate.MODE_NIGHT_YES : AppCompatDelegate.MODE_NIGHT_NO
            );
            recreate();
        });

        btnTabSignIn.setOnClickListener(v -> setMode(false));
        btnTabRegister.setOnClickListener(v -> setMode(true));
        btnSubmitAuth.setOnClickListener(v -> submit());
        btnContinueGoogle.setOnClickListener(v -> startGoogleSignIn());

        setMode(false);
    }

    @Override
    protected void onResume() {
        super.onResume();
        getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SECURE);
    }

    private void setMode(boolean signup) {
        isSignupMode = signup;
        layoutSignupFields.setVisibility(signup ? View.VISIBLE : View.GONE);
        String lang = prefs.getLanguage();
        tvTitle.setText(AppLang.t(lang, signup ? "register_title" : "login_title"));
        btnSubmitAuth.setText(signup ? "Register Account" : "Sign In");
        tvStatus.setVisibility(View.GONE);

        int activeBg = ContextCompat.getColor(this, R.color.brand_green);
        int activeText = ContextCompat.getColor(this, R.color.white);
        int inactiveBg = ContextCompat.getColor(this, R.color.card_light);
        int inactiveText = ContextCompat.getColor(this, R.color.text_primary);

        btnTabSignIn.setBackgroundTintList(ColorStateList.valueOf(signup ? inactiveBg : activeBg));
        btnTabSignIn.setTextColor(signup ? inactiveText : activeText);
        btnTabRegister.setBackgroundTintList(ColorStateList.valueOf(signup ? activeBg : inactiveBg));
        btnTabRegister.setTextColor(signup ? activeText : inactiveText);
    }

    private void showStatus(String msg, boolean isSuccess) {
        tvStatus.setText(msg);
        tvStatus.setTextColor(ContextCompat.getColor(this, isSuccess ? R.color.brand_green : R.color.rose_accent));
        tvStatus.setVisibility(View.VISIBLE);
    }

    private void setAuthControlsEnabled(boolean enabled) {
        btnSubmitAuth.setEnabled(enabled);
        btnContinueGoogle.setEnabled(enabled);
    }

    private void startGoogleSignIn() {
        setAuthControlsEnabled(false);
        tvStatus.setVisibility(View.GONE);
        try {
            Intent intent;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                intent = AccountManager.newChooseAccountIntent(
                        null, null, new String[]{"com.google"}, null, null, null, null
                );
            } else {
                intent = AccountManager.newChooseAccountIntent(
                        null, null, new String[]{"com.google"}, false, null, null, null, null
                );
            }
            googleAccountPickerLauncher.launch(intent);
        } catch (Exception e) {
            setAuthControlsEnabled(true);
            showManualGoogleEmailDialog();
        }
    }

    private void showManualGoogleEmailDialog() {
        EditText input = new EditText(this);
        input.setHint("name@gmail.com");
        input.setInputType(InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS);
        int pad = (int) (18 * getResources().getDisplayMetrics().density);
        LinearLayout wrap = new LinearLayout(this);
        wrap.setOrientation(LinearLayout.VERTICAL);
        wrap.setPadding(pad, pad / 2, pad, 0);
        wrap.addView(input);

        new AlertDialog.Builder(this)
                .setTitle("Continue with Google")
                .setMessage("Enter your Google email address to sign in:")
                .setView(wrap)
                .setPositiveButton("Continue", (d, w) -> {
                    String entered = input.getText().toString().trim();
                    if (!Patterns.EMAIL_ADDRESS.matcher(entered).matches()) {
                        showStatus("Please enter a valid Google email.", false);
                        return;
                    }
                    setAuthControlsEnabled(false);
                    handlePickedGoogleEmail(entered);
                })
                .setNegativeButton("Cancel", null)
                .show();
    }

    private void handlePickedGoogleEmail(String email) {
        showStatus("Checking Google account " + email + "...", true);
        AgriCloudSync.signInWithPickedGoogleEmail(this, email, (needsRoleChoice, user, message) -> {
            setAuthControlsEnabled(true);
            if (user == null) {
                showStatus(message, false);
                return;
            }
            if (!needsRoleChoice) {
                goToMain();
            } else {
                showRoleSelectionDialog(user);
            }
        });
    }

    private void showRoleSelectionDialog(Models.User pendingUser) {
        int pad = (int) (18 * getResources().getDisplayMetrics().density);
        LinearLayout layout = new LinearLayout(this);
        layout.setOrientation(LinearLayout.VERTICAL);
        layout.setPadding(pad, pad / 2, pad, 0);

        EditText etGoogleName = new EditText(this);
        etGoogleName.setHint("Full Name");
        etGoogleName.setText(pendingUser.name != null ? pendingUser.name : "");
        layout.addView(etGoogleName);

        Spinner spRole = new Spinner(this);
        spRole.setAdapter(new ArrayAdapter<>(
                this,
                android.R.layout.simple_spinner_dropdown_item,
                new String[]{"Tractor Driver", "Tractor Owner"}
        ));
        layout.addView(spRole);

        new AlertDialog.Builder(this)
                .setTitle("Complete Google Sign-In")
                .setMessage("Account: " + pendingUser.email + "\nConfirm your name and role:")
                .setView(layout)
                .setCancelable(false)
                .setPositiveButton("Enter Agri-App", (d, w) -> {
                    String finalName = etGoogleName.getText().toString().trim();
                    String chosenRole = spRole.getSelectedItemPosition() == 1 ? "Owner" : "Driver";
                    setAuthControlsEnabled(false);
                    AgriCloudSync.completeGoogleProfile(this, pendingUser.email, finalName, chosenRole, (ok, saved, msg) -> {
                        setAuthControlsEnabled(true);
                        if (ok && saved != null) {
                            goToMain();
                        } else {
                            showStatus(msg, false);
                        }
                    });
                })
                .setNegativeButton("Cancel", null)
                .show();
    }

    private void submit() {
        String email = etEmail.getText().toString().trim();
        String password = etPassword.getText().toString();

        if (email.isEmpty() || !Patterns.EMAIL_ADDRESS.matcher(email).matches()) {
            showStatus("Please enter a valid email address.", false);
            return;
        }
        if (password.length() < 6) {
            showStatus("Password must be at least 6 characters.", false);
            return;
        }

        setAuthControlsEnabled(false);
        tvStatus.setVisibility(View.GONE);

        if (isSignupMode) {
            String name = etName.getText().toString().trim();
            String phone = etPhone.getText().toString().trim();
            if (name.length() < 2) {
                setAuthControlsEnabled(true);
                showStatus("Full Name is required.", false);
                return;
            }
            String chosenRole = spinnerRole.getSelectedItemPosition() == 1 ? "Owner" : "Driver";
            AgriCloudSync.signup(this, name, email, password, chosenRole, phone, (ok, user, message) -> {
                setAuthControlsEnabled(true);
                if (ok) {
                    etPassword.setText("");
                    setMode(false);
                    showStatus(message, true);
                } else {
                    showStatus(message, false);
                }
            });
        } else {
            AgriCloudSync.login(this, email, password, (ok, user, message) -> {
                setAuthControlsEnabled(true);
                if (ok && user != null) {
                    goToMain();
                } else {
                    showStatus(message, false);
                }
            });
        }
    }

    private void goToMain() {
        startActivity(new Intent(this, MainActivity.class));
        finish();
    }
}
