package com.agriapp.fleet.ui;

import android.os.Bundle;
import android.view.LayoutInflater;
import android.view.View;
import android.view.ViewGroup;
import android.widget.LinearLayout;
import android.widget.TextView;

import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.fragment.app.Fragment;

import com.agriapp.fleet.R;
import com.agriapp.fleet.data.AgriLocalDb;
import com.agriapp.fleet.data.SessionPrefs;
import com.agriapp.fleet.model.Models;
import com.agriapp.fleet.util.FormatUtils;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

public class AnalyticsFragment extends Fragment {

    private TextView tvRevenue, tvDues, tvHours, tvRate, tvEmpty;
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
        long totalSecs = 0;
        Map<String, int[]> map = new LinkedHashMap<>();

        for (Models.Bill b : bills) {
            totalSecs += b.durationSecs;
            if ("Paid".equalsIgnoreCase(b.status)) {
                paidRev += b.totalAmount;
            } else {
                dues += b.totalAmount;
            }
            String wt = b.workType != null && !b.workType.isEmpty() ? b.workType : "Other";
            int[] agg = map.get(wt);
            if (agg == null) {
                agg = new int[]{0, 0};
                map.put(wt, agg);
            }
            agg[0] += 1;
            agg[1] += b.totalAmount;
        }

        int totalAll = paidRev + dues;
        int pct = totalAll > 0 ? Math.round((paidRev * 100f) / totalAll) : 0;

        tvRevenue.setText(FormatUtils.formatCurrency(paidRev));
        tvDues.setText(FormatUtils.formatCurrency(dues));
        tvHours.setText(String.format(Locale.US, "%.1f hrs", totalSecs / 3600.0));
        tvRate.setText(pct + "%");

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
