package com.agriapp.fleet.ui;

import android.content.res.ColorStateList;
import android.os.Bundle;
import android.view.LayoutInflater;
import android.view.View;
import android.view.ViewGroup;
import android.widget.ArrayAdapter;
import android.widget.Button;
import android.widget.CheckBox;
import android.widget.EditText;
import android.widget.Spinner;
import android.widget.TextView;
import android.widget.Toast;

import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.appcompat.app.AppCompatDelegate;
import androidx.core.content.ContextCompat;
import androidx.fragment.app.Fragment;

import com.agriapp.fleet.MainActivity;
import com.agriapp.fleet.R;
import com.agriapp.fleet.data.AgriCloudSync;
import com.agriapp.fleet.data.SessionPrefs;
import com.agriapp.fleet.model.Models;

public class SettingsFragment extends Fragment {

    private static final String[] MACHINE_STATUSES = {"Active", "Maintenance", "Idle"};
    private static final String[] IMPLEMENTS = {"Rotavator", "Harvest", "Disc Cultivator", "Laser Leveller", "Spring Cultivator"};

    private SessionPrefs prefs;
    private Button btnEn, btnTa, btnTe, btnKn;
    private TextView tvAiOutput;
    private EditText etAiPrompt;

    @Nullable
    @Override
    public View onCreateView(@NonNull LayoutInflater inflater, @Nullable ViewGroup container, @Nullable Bundle savedInstanceState) {
        return inflater.inflate(R.layout.fragment_settings, container, false);
    }

    @Override
    public void onViewCreated(@NonNull View view, @Nullable Bundle savedInstanceState) {
        prefs = new SessionPrefs(requireContext());
        Models.User user = prefs.getUser();

        // 1. Active Tractor & Fleet
        EditText etReg = view.findViewById(R.id.etSetTractorReg);
        EditText etModel = view.findViewById(R.id.etSetTractorModel);
        EditText etDriver = view.findViewById(R.id.etSetAssignedDriver);
        Spinner spStatus = view.findViewById(R.id.spinnerMachineStatus);
        etAiPrompt = view.findViewById(R.id.etSetAiPrompt);
        tvAiOutput = view.findViewById(R.id.tvSetAiOutput);

        spStatus.setAdapter(new ArrayAdapter<>(requireContext(), android.R.layout.simple_spinner_dropdown_item, MACHINE_STATUSES));
        etReg.setText(prefs.getTractorReg());
        etModel.setText(prefs.getTractorModel());
        etDriver.setText(!prefs.getAssignedDriver().isEmpty() ? prefs.getAssignedDriver() : (user != null ? user.name : ""));
        for (int i = 0; i < MACHINE_STATUSES.length; i++) {
            if (MACHINE_STATUSES[i].equalsIgnoreCase(prefs.getMachineStatus())) spStatus.setSelection(i);
        }

        view.findViewById(R.id.btnSetAiAnalyze).setOnClickListener(v ->
                runTractorAi(etModel.getText().toString().trim(), etAiPrompt.getText().toString().trim()));
        view.findViewById(R.id.btnSetChipFuel).setOnClickListener(v ->
                runTractorAi(etModel.getText().toString().trim(), "Fuel consumption and best RPM gear check"));
        view.findViewById(R.id.btnSetChipRate).setOnClickListener(v ->
                runTractorAi(etModel.getText().toString().trim(), "Recommended hourly tractor rate in India"));
        view.findViewById(R.id.btnSetChipWetSoil).setOnClickListener(v ->
                runTractorAi(etModel.getText().toString().trim(), "Wet paddy field soil rotavator settings"));
        view.findViewById(R.id.btnSetChipService).setOnClickListener(v ->
                runTractorAi(etModel.getText().toString().trim(), "Daily engine oil, radiator, and service checklist"));

        view.findViewById(R.id.btnSetSaveFleet).setOnClickListener(v -> {
            prefs.setTractorFleetFull(
                    etReg.getText().toString().trim(),
                    etModel.getText().toString().trim(),
                    etDriver.getText().toString().trim(),
                    MACHINE_STATUSES[spStatus.getSelectedItemPosition()]
            );
            Toast.makeText(requireContext(), "Tractor configuration saved!", Toast.LENGTH_SHORT).show();
        });

        // 2. Service Branding (Owner Only)
        View cardBranding = view.findViewById(R.id.cardSetBranding);
        boolean isOwner = user != null && user.isOwner();
        cardBranding.setVisibility(isOwner ? View.VISIBLE : View.GONE);
        EditText etService = view.findViewById(R.id.etSetServiceName);
        EditText etTagline = view.findViewById(R.id.etSetTagline);
        EditText etHelpline = view.findViewById(R.id.etSetHelpline);
        EditText etLoc = view.findViewById(R.id.etSetLocation);
        EditText etGstin = view.findViewById(R.id.etSetGstin);
        EditText etThank = view.findViewById(R.id.etSetThankNote);

        etService.setText(prefs.getServiceName());
        etTagline.setText(prefs.getServiceTagline());
        etHelpline.setText(prefs.getHelplinePhone());
        etLoc.setText(prefs.getBaseLocation());
        etGstin.setText(prefs.getGstin());
        etThank.setText(prefs.getThankYouNote());

        view.findViewById(R.id.btnSetSaveBranding).setOnClickListener(v -> {
            prefs.setBranding(
                    etService.getText().toString().trim(),
                    etTagline.getText().toString().trim(),
                    etHelpline.getText().toString().trim(),
                    etLoc.getText().toString().trim(),
                    etGstin.getText().toString().trim(),
                    etThank.getText().toString().trim()
            );
            Toast.makeText(requireContext(), "Service branding saved!", Toast.LENGTH_SHORT).show();
        });

        // 3. Billing & Digital Timer Defaults
        EditText etDefRate = view.findViewById(R.id.etSetDefaultRate);
        EditText etPrefix = view.findViewById(R.id.etSetInvoicePrefix);
        Spinner spImpl = view.findViewById(R.id.spinnerDefaultImpl);
        CheckBox cbAudio = view.findViewById(R.id.cbSetAudioAlert);

        view.findViewById(R.id.btnSetRate850).setOnClickListener(v -> etDefRate.setText("850"));
        view.findViewById(R.id.btnSetRate900).setOnClickListener(v -> etDefRate.setText("900"));
        view.findViewById(R.id.btnSetRate950).setOnClickListener(v -> etDefRate.setText("950"));
        view.findViewById(R.id.btnSetRate1200).setOnClickListener(v -> etDefRate.setText("1200"));
        view.findViewById(R.id.btnSetRate1400).setOnClickListener(v -> etDefRate.setText("1400"));

        spImpl.setAdapter(new ArrayAdapter<>(requireContext(), android.R.layout.simple_spinner_dropdown_item, IMPLEMENTS));
        etDefRate.setText(String.valueOf(prefs.getDefaultRate()));
        etPrefix.setText(prefs.getInvoicePrefix());
        cbAudio.setChecked(prefs.isAudioAlertEnabled());
        for (int i = 0; i < IMPLEMENTS.length; i++) {
            if (IMPLEMENTS[i].equalsIgnoreCase(prefs.getDefaultImplement())) spImpl.setSelection(i);
        }

        view.findViewById(R.id.btnSetSaveDefaults).setOnClickListener(v -> {
            int r = 900;
            try { r = Integer.parseInt(etDefRate.getText().toString().trim()); } catch (Exception ignored) {}
            prefs.setBillingDefaults(r, IMPLEMENTS[spImpl.getSelectedItemPosition()], etPrefix.getText().toString().trim(), cbAudio.isChecked());
            Toast.makeText(requireContext(), "Billing & timer defaults saved!", Toast.LENGTH_SHORT).show();
        });

        // 4. Language Pills
        btnEn = view.findViewById(R.id.btnLangEn);
        btnTa = view.findViewById(R.id.btnLangTa);
        btnTe = view.findViewById(R.id.btnLangTe);
        btnKn = view.findViewById(R.id.btnLangKn);
        highlightLanguage();

        btnEn.setOnClickListener(v -> applyLanguage("en"));
        btnTa.setOnClickListener(v -> applyLanguage("ta"));
        btnTe.setOnClickListener(v -> applyLanguage("te"));
        btnKn.setOnClickListener(v -> applyLanguage("kn"));

        // 5. Theme & Account Security
        TextView tvSummary = view.findViewById(R.id.tvSetProfileSummary);
        if (user != null) {
            tvSummary.setText(user.name + " • " + (isOwner ? "TRACTOR OWNER" : "TRACTOR DRIVER") + "\n" + user.email);
        }
        Button btnTheme = view.findViewById(R.id.btnSetTheme);
        btnTheme.setText(prefs.isDarkMode() ? "☀️ Switch to Light Mode" : "🌙 Switch to Dark Mode");
        btnTheme.setOnClickListener(v -> {
            boolean nextDark = !prefs.isDarkMode();
            prefs.setDarkMode(nextDark);
            AppCompatDelegate.setDefaultNightMode(
                    nextDark ? AppCompatDelegate.MODE_NIGHT_YES : AppCompatDelegate.MODE_NIGHT_NO
            );
            requireActivity().recreate();
        });

        view.findViewById(R.id.btnSetSyncNow).setOnClickListener(v -> {
            if (getActivity() instanceof MainActivity) {
                ((MainActivity) getActivity()).triggerCloudSync(true);
            }
        });

        view.findViewById(R.id.btnSetLogout).setOnClickListener(v -> {
            if (getActivity() instanceof MainActivity) {
                ((MainActivity) getActivity()).logoutAndReturnToLogin();
            }
        });
    }

    private void runTractorAi(String model, String prompt) {
        String q = (model.isEmpty() ? "Tractor" : model) + ": " + (prompt.isEmpty() ? "Fuel and rate recommendation" : prompt);
        tvAiOutput.setVisibility(View.VISIBLE);
        tvAiOutput.setText("Analyzing " + (model.isEmpty() ? "tractor" : model) + "...");
        AgriCloudSync.askAi(requireContext(), q, (reply, fromCloud) -> {
            if (!isAdded()) return;
            tvAiOutput.setText(reply.answer != null ? reply.answer : "No advice returned.");
        });
    }

    private void applyLanguage(String code) {
        prefs.setLanguage(code);
        highlightLanguage();
        if (getActivity() instanceof MainActivity) {
            ((MainActivity) getActivity()).refreshMenuLabelsAndCounts();
            ((MainActivity) getActivity()).selectNavItem(R.id.nav_settings);
        }
        Toast.makeText(requireContext(), "Language updated!", Toast.LENGTH_SHORT).show();
    }

    private void highlightLanguage() {
        String cur = prefs.getLanguage();
        styleLangBtn(btnEn, "en".equals(cur));
        styleLangBtn(btnTa, "ta".equals(cur));
        styleLangBtn(btnTe, "te".equals(cur));
        styleLangBtn(btnKn, "kn".equals(cur));
    }

    private void styleLangBtn(Button btn, boolean active) {
        int bg = ContextCompat.getColor(requireContext(), active ? R.color.brand_green : R.color.card_light);
        int fg = ContextCompat.getColor(requireContext(), active ? R.color.white : R.color.text_primary);
        btn.setBackgroundTintList(ColorStateList.valueOf(bg));
        btn.setTextColor(fg);
    }
}
