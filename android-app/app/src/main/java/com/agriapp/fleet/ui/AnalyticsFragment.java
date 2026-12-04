package com.agriapp.fleet.ui;

import android.os.Bundle;
import android.view.LayoutInflater;
import android.view.View;
import android.view.ViewGroup;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;

import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.fragment.app.Fragment;

import com.agriapp.fleet.R;
import com.agriapp.fleet.data.AgriLocalDb;
import com.agriapp.fleet.data.SessionPrefs;
import com.agriapp.fleet.model.Models;
import com.agriapp.fleet.ui.view.MonthlyBarChartView;
import com.agriapp.fleet.util.FormatUtils;

import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

public class AnalyticsFragment extends Fragment {

    private TextView tvRevenue, tvDues, tvHours, tvRate, tvEmpty, tvRatioDetails;
    private ProgressBar pbSettled;
    private MonthlyBarChartView monthlyChart;
    private LinearLayout layoutBreakdown;

    @Nullable
    @Override
    public View onCreateView(@NonNull LayoutInflater inflater, @Nullable ViewGroup container, @Nullable Bundle savedInstanceState) {
        return inflater.inflate(R.layout.fragment_analytics, container, false);
    }

    @Override
    public void onViewCreated(@NonNull View view, @Nullable Bundle savedInstanceState) {
        tvRevenue = view.findViewById(R.id.tvAnalRevenue);
        tvDues = view.findViewById(R.id.tvAnalDues);
        tvHours = view.findViewById(R.id.tvAnalHours);
        tvRate = view.findViewById(R.id.tvAnalRate);
        tvEmpty = view.findViewById(R.id.tvAnalBreakdownEmpty);
        tvRatioDetails = view.findViewById(R.id.tvAnalRatioDetails);
        pbSettled = view.findViewById(R.id.pbAnalSettled);
        monthlyChart = view.findViewById(R.id.monthlyBarChart);
        layoutBreakdown = view.findViewById(R.id.layoutBreakdownList);
        reload();
    }

    public void reload() {
        if (!isAdded()) return;
        Models.User u = new SessionPrefs(requireContext()).getUser();
        String driverFilter = (u != null && !u.isOwner()) ? u.name : null;
        List<Models.Bill> bills = AgriLocalDb.getInstance(requireContext()).getBills(driverFilter);

        int paidRev = 0;
        int dues = 0;
        int paidCount = 0;
        int pendingCount = 0;
        long totalSecs = 0;
        Map<String, int[]> map = new LinkedHashMap<>();
        Map<String, double[]> monthMap = new LinkedHashMap<>();
        SimpleDateFormat monthFmt = new SimpleDateFormat("MMM", Locale.US);

        for (Models.Bill b : bills) {
            totalSecs += b.durationSecs;
            if ("Paid".equalsIgnoreCase(b.status)) {
                paidRev += b.totalAmount;
                paidCount++;
            } else {
                dues += b.totalAmount;
                pendingCount++;
            }
            String wt = b.workType != null && !b.workType.isEmpty() ? b.workType : "Other";
            int[] agg = map.get(wt);
            if (agg == null) {
                agg = new int[]{0, 0};
                map.put(wt, agg);
            }
            agg[0] += 1;
            agg[1] += b.totalAmount;

            String mLabel = b.createdAtMs > 0
                    ? monthFmt.format(new Date(b.createdAtMs))
                    : monthFmt.format(new Date());
            double[] mAgg = monthMap.get(mLabel);
            if (mAgg == null) {
                mAgg = new double[]{0, 0};
                monthMap.put(mLabel, mAgg);
            }
            mAgg[0] += b.totalAmount;
            mAgg[1] += b.durationSecs / 3600.0;
        }

        int totalAll = paidRev + dues;
        int pct = totalAll > 0 ? Math.round((paidRev * 100f) / totalAll) : 0;

        tvRevenue.setText(FormatUtils.formatCurrency(paidRev));
        tvDues.setText(FormatUtils.formatCurrency(dues));
        tvHours.setText(String.format(Locale.US, "%.1f hrs", totalSecs / 3600.0));
        tvRate.setText(pct + "%");
        pbSettled.setProgress(pct);
        tvRatioDetails.setText("Paid (" + paidCount + "): " + FormatUtils.formatCurrency(paidRev)
                + "   •   Pending (" + pendingCount + "): " + FormatUtils.formatCurrency(dues));

        List<MonthlyBarChartView.MonthEntry> chartEntries = new ArrayList<>();
        for (Map.Entry<String, double[]> entry : monthMap.entrySet()) {
            chartEntries.add(new MonthlyBarChartView.MonthEntry(
                    entry.getKey(),
                    (int) Math.round(entry.getValue()[0]),
                    (float) entry.getValue()[1]
            ));
        }
        monthlyChart.setEntries(chartEntries);

        // Rebuild breakdown rows dynamically cleanly
        while (layoutBreakdown.getChildCount() > 2) {
            layoutBreakdown.removeViewAt(2);
        }
        tvEmpty.setVisibility(map.isEmpty() ? View.VISIBLE : View.GONE);

        for (Map.Entry<String, int[]> entry : map.entrySet()) {
            TextView row = new TextView(requireContext());
            row.setPadding(0, 14, 0, 6);
            row.setTextSize(13f);
            row.setTextColor(getResources().getColor(R.color.text_primary));
            row.setText("• " + entry.getKey() + " — " + entry.getValue()[0] + " jobs • " + FormatUtils.formatCurrency(entry.getValue()[1]));
            layoutBreakdown.addView(row);
        }
    }
}
