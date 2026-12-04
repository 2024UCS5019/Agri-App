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
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.widget.ArrayAdapter;
import android.widget.Button;
import android.widget.EditText;
import android.widget.ImageView;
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

import org.json.JSONObject;

import java.util.Iterator;

public class LoginActivity extends AppCompatActivity {

    private boolean isSignupMode = false;
    private SessionPrefs prefs;

    private Button btnTabSignIn, btnTabRegister, btnSubmitAuth, btnThemeToggle, btnLoginLang;
    private View btnContinueGoogle;
    private LinearLayout layoutSignupFields;
    private EditText etName, etPhone, etEmail, etPassword;
    private Spinner spinnerRole;
    private TextView tvStatus, tvTitle, tvSubtitle, tvGoogleAvatar, tvGoogleMainLabel, tvGoogleEmailSub;
    private TextView tvSwitchGoogleAccount, tvBottomPrompt;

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
        tvSubtitle = findViewById(R.id.tvLoginSubtitle);
        tvGoogleAvatar = findViewById(R.id.tvGoogleAvatar);
        tvGoogleMainLabel = findViewById(R.id.tvGoogleMainLabel);
        tvGoogleEmailSub = findViewById(R.id.tvGoogleEmailSub);
        tvSwitchGoogleAccount = findViewById(R.id.tvSwitchGoogleAccount);
        tvBottomPrompt = findViewById(R.id.tvLoginBottomPrompt);

        // Default Role Category = Tractor Owner (index 0)
        ArrayAdapter<String> roleAdapter = new ArrayAdapter<>(
                this,
                android.R.layout.simple_spinner_dropdown_item,
                new String[]{"Tractor Owner", "Tractor Driver"}
        );
        spinnerRole.setAdapter(roleAdapter);
        spinnerRole.setSelection(0);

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
        tvBottomPrompt.setOnClickListener(v -> setMode(!isSignupMode));
        btnSubmitAuth.setOnClickListener(v -> submit());

        refreshGoogleButtonPreview();
        btnContinueGoogle.setOnClickListener(v -> showWebStyleGoogleChooserDialog());
        tvSwitchGoogleAccount.setOnClickListener(v -> launchSystemGoogleAccountPicker());

        setMode(false);
    }

    @Override
    protected void onResume() {
        super.onResume();
        getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SECURE);
    }

    private void refreshGoogleButtonPreview() {
        String lastEmail = prefs.getLastGoogleEmail();
        String lastName = prefs.getLastGoogleName();
        if (lastEmail != null && !lastEmail.isEmpty()) {
            String initial = (lastName != null && !lastName.isEmpty())
                    ? String.valueOf(Character.toUpperCase(lastName.charAt(0)))
                    : String.valueOf(Character.toUpperCase(lastEmail.charAt(0)));
            tvGoogleAvatar.setText(initial);
            tvGoogleAvatar.setVisibility(View.VISIBLE);
            tvGoogleMainLabel.setText("Continue as " + (lastName != null && !lastName.isEmpty() ? lastName : lastEmail.split("@")[0]));
            tvGoogleEmailSub.setText(lastEmail);
            tvGoogleEmailSub.setVisibility(View.VISIBLE);
            tvSwitchGoogleAccount.setVisibility(View.VISIBLE);
        } else {
            tvGoogleAvatar.setVisibility(View.GONE);
            tvGoogleMainLabel.setText("Continue with Google");
            tvGoogleEmailSub.setVisibility(View.GONE);
            tvSwitchGoogleAccount.setVisibility(View.GONE);
        }
    }

    private void setMode(boolean signup) {
        isSignupMode = signup;
        layoutSignupFields.setVisibility(signup ? View.VISIBLE : View.GONE);
        String lang = prefs.getLanguage();
        tvTitle.setText(AppLang.t(lang, signup ? "register_title" : "login_title"));
        tvSubtitle.setText(AppLang.t(lang, signup ? "register_sub" : "login_sub"));
        btnSubmitAuth.setText(signup ? "Register Account  →" : "Sign In  →");
        tvBottomPrompt.setText(signup ? "Already registered? Sign in here" : "Don't have an account? Create one now");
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

    /**
     * Web-style "Sign in with Google -> Choose an account" modern dialog matching Sample Image #2,
     * backed by known saved Google accounts and native Android device Google account picker.
     */
    private void showWebStyleGoogleChooserDialog() {
        JSONObject known = prefs.getKnownGoogleAccounts();
        if (known.length() == 0) {
            launchSystemGoogleAccountPicker();
            return;
        }

        float d = getResources().getDisplayMetrics().density;
        int pad = (int) (18 * d);

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setPadding(pad, pad, pad, (int) (8 * d));

        // Top Google Header
        LinearLayout top = new LinearLayout(this);
        top.setOrientation(LinearLayout.HORIZONTAL);
        top.setGravity(Gravity.CENTER_VERTICAL);
        ImageView gIcon = new ImageView(this);
        gIcon.setImageResource(R.drawable.ic_google_g);
        top.addView(gIcon, new LinearLayout.LayoutParams((int) (20 * d), (int) (20 * d)));
        TextView gTitle = new TextView(this);
        gTitle.setText("  Sign in with Google");
        gTitle.setTextColor(ContextCompat.getColor(this, R.color.text_secondary));
        gTitle.setTextSize(13f);
        top.addView(gTitle);
        root.addView(top);

        TextView heading = new TextView(this);
        heading.setText("Choose an account");
        heading.setTextColor(ContextCompat.getColor(this, R.color.text_primary));
        heading.setTextSize(20f);
        heading.setPadding(0, (int) (10 * d), 0, (int) (2 * d));
        root.addView(heading);

        TextView sub = new TextView(this);
        sub.setText("to continue to Agri-App");
        sub.setTextColor(ContextCompat.getColor(this, R.color.text_secondary));
        sub.setTextSize(12f);
        sub.setPadding(0, 0, 0, (int) (12 * d));
        root.addView(sub);

        AlertDialog dialog = new AlertDialog.Builder(this)
                .setView(root)
                .setNegativeButton("Cancel", null)
                .create();

        int[] avatarColors = {0xFFEA580C, 0xFF15803D, 0xFF2563EB, 0xFF7C3AED};
        int idx = 0;
        Iterator<String> keys = known.keys();
        while (keys.hasNext()) {
            final String accEmail = keys.next();
            final String accName = known.optString(accEmail, accEmail.split("@")[0]);
            int badgeColor = avatarColors[idx % avatarColors.length];
            idx++;

            LinearLayout row = new LinearLayout(this);
            row.setOrientation(LinearLayout.HORIZONTAL);
            row.setGravity(Gravity.CENTER_VERTICAL);
            row.setPadding((int) (8 * d), (int) (10 * d), (int) (8 * d), (int) (10 * d));

            TextView avatar = new TextView(this);
            char firstChar = (accName != null && !accName.isEmpty()) ? accName.charAt(0) : 'G';
            avatar.setText(String.valueOf(Character.toUpperCase(firstChar)));
            avatar.setTextColor(0xFFFFFFFF);
            avatar.setBackgroundColor(badgeColor);
            avatar.setGravity(Gravity.CENTER);
            avatar.setTextSize(14f);
            row.addView(avatar, new LinearLayout.LayoutParams((int) (36 * d), (int) (36 * d)));

            LinearLayout col = new LinearLayout(this);
            col.setOrientation(LinearLayout.VERTICAL);
            col.setPadding((int) (12 * d), 0, 0, 0);
            TextView tvN = new TextView(this);
            tvN.setText(accName);
            tvN.setTextColor(ContextCompat.getColor(this, R.color.text_primary));
            tvN.setTextSize(14f);
            TextView tvE = new TextView(this);
            tvE.setText(accEmail);
            tvE.setTextColor(ContextCompat.getColor(this, R.color.text_secondary));
            tvE.setTextSize(12f);
            col.addView(tvN);
            col.addView(tvE);
            row.addView(col, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));

            row.setOnClickListener(v -> {
                dialog.dismiss();
                setAuthControlsEnabled(false);
                handlePickedGoogleEmail(accEmail);
            });
            root.addView(row);

            View sep = new View(this);
            sep.setBackgroundColor(ContextCompat.getColor(this, R.color.card_border));
            root.addView(sep, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 1));
        }

        Button btnOther = new Button(this);
        btnOther.setText("👤 Use another account");
        btnOther.setAllCaps(false);
        btnOther.setOnClickListener(v -> {
            dialog.dismiss();
            launchSystemGoogleAccountPicker();
        });
        root.addView(btnOther);

        dialog.show();
    }

    private void launchSystemGoogleAccountPicker() {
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
            prefs.saveGoogleHint(user.email, user.name);
            refreshGoogleButtonPreview();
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

        // Default Role = Tractor Owner (index 0)
        Spinner spRole = new Spinner(this);
        spRole.setAdapter(new ArrayAdapter<>(
                this,
                android.R.layout.simple_spinner_dropdown_item,
                new String[]{"Tractor Owner", "Tractor Driver"}
        ));
        spRole.setSelection(0);
        layout.addView(spRole);

        new AlertDialog.Builder(this)
                .setTitle("Complete Google Sign-In")
                .setMessage("Account: " + pendingUser.email + "\nConfirm your name and role:")
                .setView(layout)
                .setCancelable(false)
                .setPositiveButton("Enter Agri-App", (d, w) -> {
                    String finalName = etGoogleName.getText().toString().trim();
                    String chosenRole = spRole.getSelectedItemPosition() == 0 ? "Owner" : "Driver";
                    setAuthControlsEnabled(false);
                    AgriCloudSync.completeGoogleProfile(this, pendingUser.email, finalName, chosenRole, (ok, saved, msg) -> {
                        setAuthControlsEnabled(true);
                        if (ok && saved != null) {
                            prefs.saveGoogleHint(saved.email, saved.name);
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
            // Index 0 = Tractor Owner (default), Index 1 = Tractor Driver
            String chosenRole = spinnerRole.getSelectedItemPosition() == 0 ? "Owner" : "Driver";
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
