package com.agriapp.fleet.ui;

import android.os.Bundle;
import android.view.LayoutInflater;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.TextView;

import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.fragment.app.Fragment;

import com.agriapp.fleet.R;
import com.agriapp.fleet.data.AgriCloudSync;
import com.agriapp.fleet.data.AgriLocalDb;
import com.agriapp.fleet.model.Models;
import com.agriapp.fleet.ui.view.RadarChartView;
import com.agriapp.fleet.util.FormatUtils;

import java.util.List;
import java.util.Locale;

public class OwnerAiHubFragment extends Fragment {

    private TextView tvFuelEco, tvPrecision, tvOpCount, tvEmptyOps, tvRadarTitle, tvRadarStats, tvAiResponse;
    private LinearLayout layoutOperators;
    private RadarChartView radarView;
    private EditText etPrompt;

    @Nullable
    @Override
    public View onCreateView(@NonNull LayoutInflater inflater, @Nullable ViewGroup container, @Nullable Bundle savedInstanceState) {
        return inflater.inflate(R.layout.fragment_owner_ai_hub, container, false);
    }

    @Override
    public void onViewCreated(@NonNull View view, @Nullable Bundle savedInstanceState) {
        tvFuelEco = view.findViewById(R.id.tvHubFuelEco);
        tvPrecision = view.findViewById(R.id.tvHubPrecision);
        tvOpCount = view.findViewById(R.id.tvHubOperatorsCount);
        tvEmptyOps = view.findViewById(R.id.tvHubEmptyOperators);
        tvRadarTitle = view.findViewById(R.id.tvHubRadarTitle);
        tvRadarStats = view.findViewById(R.id.tvHubRadarStats);
        tvAiResponse = view.findViewById(R.id.tvHubAiResponse);
        layoutOperators = view.findViewById(R.id.layoutHubOperators);
        radarView = view.findViewById(R.id.radarChartView);
        etPrompt = view.findViewById(R.id.etHubPrompt);

        view.findViewById(R.id.btnHubAnalyze).setOnClickListener(v -> runAnalysis(etPrompt.getText().toString().trim()));
        view.findViewById(R.id.btnHubCutDiesel).setOnClickListener(v -> runAnalysis("How can our tractor fleet cut diesel consumption by 15%?"));
        view.findViewById(R.id.btnHubDriverBonus).setOnClickListener(v -> runAnalysis("Suggest a fair driver bonus formula based on hours worked and paid recovery."));
        view.findViewById(R.id.btnHubDispatch).setOnClickListener(v -> runAnalysis("Recommend seasonal tractor dispatch scheduling for paddy & sugarcane."));
        view.findViewById(R.id.btnHubWear).setOnClickListener(v -> runAnalysis("Identify machinery wear checks for rotavator blades and tractor hydraulics."));

        reload();
    }

    public void reload() {
        if (!isAdded()) return;
        AgriLocalDb db = AgriLocalDb.getInstance(requireContext());
        List<Models.Driver> drivers = db.getDrivers();
        List<Models.Bill> bills = db.getBills(null);

        layoutOperators.removeAllViews();
        tvOpCount.setText(String.valueOf(drivers.size()));
        tvEmptyOps.setVisibility(drivers.isEmpty() ? View.VISIBLE : View.GONE);

        if (drivers.isEmpty() && bills.isEmpty()) {
            tvFuelEco.setText("0.00 L/hr");
            tvPrecision.setText("0%");
            tvRadarTitle.setText("Hexagonal Quantum Radar (Waiting for fleet data)");
            radarView.setValues(new float[]{0, 0, 0, 0, 0, 0});
            tvRadarStats.setText("0 jobs logged • ₹0 total billing");
            return;
        }

        if (!drivers.isEmpty()) {
            for (Models.Driver d : drivers) {
                Button chip = new Button(requireContext());
                chip.setText(d.name + " • " + d.status);
                chip.setAllCaps(false);
                chip.setTextSize(12f);
                LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                        ViewGroup.LayoutParams.WRAP_CONTENT,
                        ViewGroup.LayoutParams.WRAP_CONTENT
                );
                lp.setMarginEnd(16);
                chip.setLayoutParams(lp);
                chip.setOnClickListener(v -> showDriverTelemetry(d.name, bills));
                layoutOperators.addView(chip);
            }
            showDriverTelemetry(drivers.get(0).name, bills);
        } else {
            showDriverTelemetry(null, bills);
        }
    }

    private void showDriverTelemetry(@Nullable String driverFilter, List<Models.Bill> allBills) {
        int jobs = 0;
        int paidJobs = 0;
        int totalAmt = 0;
        long totalSecs = 0;
        for (Models.Bill b : allBills) {
            if (driverFilter != null && b.driverName != null && !b.driverName.equalsIgnoreCase(driverFilter)) {
                continue;
            }
            jobs++;
            totalAmt += b.totalAmount;
            totalSecs += b.durationSecs;
            if ("Paid".equalsIgnoreCase(b.status)) paidJobs++;
        }

        double hrs = totalSecs / 3600.0;
        float recoveryPct = jobs > 0 ? (paidJobs * 100f) / jobs : 0f;
        float volumeScore = Math.min(100f, jobs * 15f);
        float speedScore = hrs > 0 ? Math.min(100f, (float) (55 + hrs * 4)) : 0f;
        float ecoScore = jobs > 0 ? 84f : 0f;
        float depthScore = jobs > 0 ? Math.max(70f, recoveryPct) : 0f;
        float careScore = jobs > 0 ? 88f : 0f;

        tvFuelEco.setText(jobs > 0 ? "3.65 L/hr" : "0.00 L/hr");
        tvPrecision.setText(Math.round(recoveryPct) + "%");
        tvRadarTitle.setText(driverFilter != null
                ? "Hexagonal Quantum Radar: " + driverFilter
                : "Hexagonal Quantum Radar: Whole Fleet");

        radarView.setValues(new float[]{ecoScore, speedScore, depthScore, careScore, recoveryPct, volumeScore});
        tvRadarStats.setText(String.format(Locale.US,
                "%d jobs • %.1f hrs • %s billed • %d%% paid recovery",
                jobs, hrs, FormatUtils.formatCurrency(totalAmt), Math.round(recoveryPct)));
    }

    private void runAnalysis(String question) {
        if (question.isEmpty()) {
            question = "Give a strategic diesel & revenue optimization plan for my fleet.";
        }
        tvAiResponse.setText("Analyzing fleet telemetry...");
        AgriCloudSync.askAi(requireContext(), question, null, (reply, fromCloud) -> {
            if (!isAdded()) return;
            StringBuilder out = new StringBuilder();
            out.append(reply.answer != null ? reply.answer : "");
            if (reply.steps != null && !reply.steps.isEmpty()) {
                out.append("\n\nAction Directives:");
                for (String s : reply.steps) out.append("\n• ").append(s);
            }
            out.append(fromCloud ? "\n\n[Source: Cloud AI]" : "\n\n[Source: Offline Fleet AI]");
            tvAiResponse.setText(out.toString());
        });
    }
}
