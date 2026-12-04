package com.agriapp.fleet.ui;

import android.content.Intent;
import android.os.Bundle;
import android.view.View;
import android.widget.ArrayAdapter;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.Spinner;
import android.widget.TextView;

import androidx.appcompat.app.AppCompatActivity;
import androidx.appcompat.app.AppCompatDelegate;

import com.agriapp.fleet.MainActivity;
import com.agriapp.fleet.R;
import com.agriapp.fleet.data.AgriCloudSync;
import com.agriapp.fleet.data.SessionPrefs;
import com.agriapp.fleet.model.Models;

public class LoginActivity extends AppCompatActivity {

    private boolean isSignupMode = false;
    private SessionPrefs prefs;

    private Button btnTabSignIn, btnTabRegister, btnSubmitAuth, btnThemeToggle;
    private LinearLayout layoutSignupFields;
    private EditText etName, etPhone, etEmail, etPassword;
    private Spinner spinnerRole;
    private TextView tvStatus, tvTitle;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        prefs = new SessionPrefs(this);
        AppCompatDelegate.setDefaultNightMode(
                prefs.isDarkMode() ? AppCompatDelegate.MODE_NIGHT_YES : AppCompatDelegate.MODE_NIGHT_NO
        );
        super.onCreate(savedInstanceState);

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
        btnThemeToggle = findViewById(R.id.btnLoginThemeToggle);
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

        setMode(false);
    }

    private void setMode(boolean signup) {
        isSignupMode = signup;
        layoutSignupFields.setVisibility(signup ? View.VISIBLE : View.GONE);
        tvTitle.setText(signup ? "Register Operator Profile" : "Agri-App Operator Access");
        btnSubmitAuth.setText(signup ? "Register Account" : "Sign In");
        tvStatus.setVisibility(View.GONE);
    }

    private void showStatus(String msg, boolean isSuccess) {
        tvStatus.setText(msg);
        tvStatus.setTextColor(getResources().getColor(isSuccess ? R.color.brand_green : R.color.rose_accent));
        tvStatus.setVisibility(View.VISIBLE);
    }

    private void submit() {
        String email = etEmail.getText().toString().trim();
        String password = etPassword.getText().toString();

        if (email.isEmpty() || !email.contains("@")) {
            showStatus("Please enter a valid email address.", false);
            return;
        }
        if (password.length() < 6) {
            showStatus("Password must be at least 6 characters.", false);
            return;
        }

        btnSubmitAuth.setEnabled(false);
        tvStatus.setVisibility(View.GONE);

        if (isSignupMode) {
            String name = etName.getText().toString().trim();
            String phone = etPhone.getText().toString().trim();
            if (name.length() < 2) {
                btnSubmitAuth.setEnabled(true);
                showStatus("Full Name is required.", false);
                return;
            }
            String chosenRole = spinnerRole.getSelectedItemPosition() == 1 ? "Owner" : "Driver";
            AgriCloudSync.signup(this, name, email, password, chosenRole, phone, (ok, user, message) -> {
                btnSubmitAuth.setEnabled(true);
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
                btnSubmitAuth.setEnabled(true);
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
