package com.agriapp.fleet.ui;

import android.app.DatePickerDialog;
import android.os.Bundle;
import android.text.Editable;
import android.text.TextWatcher;
import android.view.LayoutInflater;
import android.view.View;
import android.view.ViewGroup;
import android.widget.AdapterView;
import android.widget.ArrayAdapter;
import android.widget.Button;
import android.widget.EditText;
import android.widget.Spinner;
import android.widget.TextView;
import android.widget.Toast;

import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.fragment.app.Fragment;

import com.agriapp.fleet.MainActivity;
import com.agriapp.fleet.R;
import com.agriapp.fleet.data.AgriCloudSync;
import com.agriapp.fleet.data.SessionPrefs;
import com.agriapp.fleet.model.Models;
import com.agriapp.fleet.util.FormatUtils;

import java.util.Calendar;
import java.util.Locale;
import java.util.Random;

public class ManualBillFragment extends Fragment {

    private static final String[] MODES = {"By Duration (Hours & Mins)", "By Land Area (Acres & Cents)", "Fixed Contract / Package"};
    private static final String[] SHIFTS = {"Morning", "Afternoon", "Evening", "Night"};
    private static final String[] SEASONS = {"Samba (Main Season)", "Kuruvai", "Navarai", "Summer"};
    private static final String[] IMPLEMENTS = {"Rotavator", "Combine Harvest", "Disc Cultivator", "Laser Leveller", "Spring Cultivator", "Custom"};
    private static final int[] DEFAULT_RATES = {900, 1400, 950, 1200, 850, 900};

    private Spinner spinnerMode, spinnerImpl, spinnerShift, spinnerSeason;
    private EditText etName, etPhone, etLocation, etPrimary, etSecondary, etRate, etExtra, etDiscount, etNotes;
    private Button btnPending, btnPaid, btnSave, btnDate;
    private TextView tvTotal;
    private String status = "Pending";
    private String selectedDate = "";
    private boolean ignoreInitialImplEvent = true;
    private SessionPrefs prefs;

    @Nullable
    @Override
    public View onCreateView(@NonNull LayoutInflater inflater, @Nullable ViewGroup container, @Nullable Bundle savedInstanceState) {
        return inflater.inflate(R.layout.fragment_manual_bill, container, false);
    }

    @Override
    public void onViewCreated(@NonNull View view, @Nullable Bundle savedInstanceState) {
        prefs = new SessionPrefs(requireContext());
        spinnerMode = view.findViewById(R.id.spinnerManualMode);
        spinnerImpl = view.findViewById(R.id.spinnerMbImplement);
        spinnerShift = view.findViewById(R.id.spinnerMbShift);
        spinnerSeason = view.findViewById(R.id.spinnerMbSeason);
        btnDate = view.findViewById(R.id.btnMbDate);

        etName = view.findViewById(R.id.etMbFarmerName);
        etPhone = view.findViewById(R.id.etMbFarmerPhone);
        etLocation = view.findViewById(R.id.etMbLocation);
        etPrimary = view.findViewById(R.id.etMbPrimaryQty);
        etSecondary = view.findViewById(R.id.etMbSecondaryQty);
        etRate = view.findViewById(R.id.etMbRate);
        etExtra = view.findViewById(R.id.etMbExtra);
        etDiscount = view.findViewById(R.id.etMbDiscount);
        etNotes = view.findViewById(R.id.etMbNotes);
        btnPending = view.findViewById(R.id.btnMbPending);
        btnPaid = view.findViewById(R.id.btnMbPaid);
        btnSave = view.findViewById(R.id.btnMbSave);
        tvTotal = view.findViewById(R.id.tvMbPreviewTotal);

        spinnerMode.setAdapter(new ArrayAdapter<>(requireContext(), android.R.layout.simple_spinner_dropdown_item, MODES));
        spinnerImpl.setAdapter(new ArrayAdapter<>(requireContext(), android.R.layout.simple_spinner_dropdown_item, IMPLEMENTS));
        spinnerShift.setAdapter(new ArrayAdapter<>(requireContext(), android.R.layout.simple_spinner_dropdown_item, SHIFTS));
        spinnerSeason.setAdapter(new ArrayAdapter<>(requireContext(), android.R.layout.simple_spinner_dropdown_item, SEASONS));

        String defImpl = prefs.getDefaultImplement();
        for (int i = 0; i < IMPLEMENTS.length; i++) {
            if (IMPLEMENTS[i].equalsIgnoreCase(defImpl)) {
                spinnerImpl.setSelection(i);
                break;
            }
        }
        etRate.setText(String.valueOf(prefs.getDefaultRate()));
        ignoreInitialImplEvent = true;

        selectedDate = FormatUtils.shortDateNow();
        btnDate.setText("📅 " + selectedDate);
        btnDate.setOnClickListener(v -> pickDate());

        view.findViewById(R.id.btnMbGoHistory).setOnClickListener(v -> {
            if (getActivity() instanceof MainActivity) {
                ((MainActivity) getActivity()).selectNavItem(R.id.nav_work_history);
            }
        });
        view.findViewById(R.id.btnMbReset).setOnClickListener(v -> resetFields());

        TextWatcher watcher = new TextWatcher() {
            @Override public void beforeTextChanged(CharSequence s, int start, int count, int after) {}
            @Override public void onTextChanged(CharSequence s, int start, int before, int count) { updateTotal(); }
            @Override public void afterTextChanged(Editable s) {}
        };
        etPrimary.addTextChangedListener(watcher);
        etSecondary.addTextChangedListener(watcher);
        etRate.addTextChangedListener(watcher);
        etExtra.addTextChangedListener(watcher);
        etDiscount.addTextChangedListener(watcher);

        spinnerMode.setOnItemSelectedListener(new AdapterView.OnItemSelectedListener() {
            @Override
            public void onItemSelected(AdapterView<?> parent, View v, int pos, long id) {
                if (pos == 0) {
                    etPrimary.setHint("Hours");
                    etSecondary.setHint("Minutes");
                    etSecondary.setVisibility(View.VISIBLE);
                    etRate.setVisibility(View.VISIBLE);
                } else if (pos == 1) {
                    etPrimary.setHint("Acres");
                    etSecondary.setHint("Cents (0-99)");
                    etSecondary.setVisibility(View.VISIBLE);
                    etRate.setVisibility(View.VISIBLE);
                } else {
                    etPrimary.setHint("Fixed Contract ₹");
                    etSecondary.setVisibility(View.GONE);
                    etRate.setVisibility(View.GONE);
                }
                updateTotal();
            }
            @Override public void onNothingSelected(AdapterView<?> parent) {}
        });

        spinnerImpl.setOnItemSelectedListener(new AdapterView.OnItemSelectedListener() {
            @Override
            public void onItemSelected(AdapterView<?> parent, View v, int pos, long id) {
                if (ignoreInitialImplEvent) {
                    ignoreInitialImplEvent = false;
                    return;
                }
                etRate.setText(String.valueOf(DEFAULT_RATES[pos]));
                updateTotal();
            }
            @Override public void onNothingSelected(AdapterView<?> parent) {}
        });

        btnPending.setOnClickListener(v -> { status = "Pending"; updateStatusUi(); });
        btnPaid.setOnClickListener(v -> { status = "Paid"; updateStatusUi(); });
        btnSave.setOnClickListener(v -> submit());

        updateStatusUi();
        updateTotal();
    }

    private void pickDate() {
        Calendar cal = Calendar.getInstance();
        new DatePickerDialog(requireContext(), (dp, y, m, d) -> {
            selectedDate = String.format(Locale.US, "%02d/%02d/%04d", d, m + 1, y);
            btnDate.setText("📅 " + selectedDate);
        }, cal.get(Calendar.YEAR), cal.get(Calendar.MONTH), cal.get(Calendar.DAY_OF_MONTH)).show();
    }

    private void resetFields() {
        etName.setText("");
        etPhone.setText("");
        etLocation.setText("");
        etPrimary.setText("1");
        etSecondary.setText("30");
        etExtra.setText("0");
        etDiscount.setText("0");
        etNotes.setText("");
        status = "Pending";
        updateStatusUi();
        updateTotal();
    }

    private void updateStatusUi() {
        boolean isPaid = "Paid".equals(status);
        btnPaid.setBackgroundTintList(android.content.res.ColorStateList.valueOf(
                getResources().getColor(isPaid ? R.color.brand_green : R.color.card_light)));
        btnPaid.setTextColor(getResources().getColor(isPaid ? R.color.white : R.color.text_secondary));
        btnPending.setBackgroundTintList(android.content.res.ColorStateList.valueOf(
                getResources().getColor(!isPaid ? R.color.amber_accent : R.color.card_light)));
        btnPending.setTextColor(getResources().getColor(!isPaid ? R.color.white : R.color.text_secondary));
    }

    private double parseD(EditText et) {
        try {
            String s = et.getText().toString().trim();
            return s.isEmpty() ? 0 : Double.parseDouble(s);
        } catch (Exception e) {
            return 0;
        }
    }

    private int calculateFinalTotal() {
        int mode = spinnerMode.getSelectedItemPosition();
        double p = parseD(etPrimary);
        double s = parseD(etSecondary);
        double rate = parseD(etRate);
        double extra = parseD(etExtra);
        double disc = parseD(etDiscount);

        double base;
        if (mode == 0) {
            double totalMins = p * 60.0 + s;
            base = Math.round((rate * totalMins) / 60.0);
        } else if (mode == 1) {
            double acres = p + s / 100.0;
            base = Math.round(acres * rate);
        } else {
            base = p;
        }
        return (int) Math.max(0, Math.round(base + extra - disc));
    }

    private void updateTotal() {
        tvTotal.setText("Net Payable Amount: " + FormatUtils.formatCurrency(calculateFinalTotal()));
    }

    private void submit() {
        String name = etName.getText().toString().trim();
        String phone = etPhone.getText().toString().trim();
        if (name.length() < 2) {
            Toast.makeText(requireContext(), "Farmer Name required", Toast.LENGTH_SHORT).show();
            return;
        }
        if (!FormatUtils.isValidIndianMobile(phone)) {
            Toast.makeText(requireContext(), "Enter valid 10-digit Indian mobile number", Toast.LENGTH_SHORT).show();
            return;
        }

        int mode = spinnerMode.getSelectedItemPosition();
        double p = parseD(etPrimary);
        double s = parseD(etSecondary);
        int totalAmt = calculateFinalTotal();
        if (totalAmt <= 0) {
            Toast.makeText(requireContext(), "Enter valid duration, area, or amount", Toast.LENGTH_SHORT).show();
            return;
        }

        Models.User u = prefs.getUser();
        Models.Bill bill = new Models.Bill();
        bill.billId = "#" + prefs.getInvoicePrefix() + (10000 + new Random().nextInt(90000));
        bill.customerName = name;
        bill.customerPhone = "+91" + FormatUtils.cleanNational10Digits(phone);
        bill.driverName = u != null ? u.name : "Operator";
        bill.workType = IMPLEMENTS[spinnerImpl.getSelectedItemPosition()];
        bill.location = etLocation.getText().toString().trim();
        bill.season = SEASONS[spinnerSeason.getSelectedItemPosition()];
        bill.ratePerHour = (int) Math.round(parseD(etRate));
        bill.totalAmount = totalAmt;
        bill.status = status;
        bill.notes = etNotes.getText().toString().trim();
        bill.date = selectedDate + " (" + SHIFTS[spinnerShift.getSelectedItemPosition()] + ")";
        bill.createdAtMs = System.currentTimeMillis();

        if (mode == 0) {
            long secs = Math.round((p * 60.0 + s) * 60.0);
            bill.durationSecs = secs;
            bill.durationFormatted = FormatUtils.formatBillDuration(secs);
        } else if (mode == 1) {
            bill.durationSecs = 0;
            bill.durationFormatted = String.format(Locale.US, "%.2f Acres", p + s / 100.0);
        } else {
            bill.durationSecs = 0;
            bill.durationFormatted = "Contract Fixed";
        }

        btnSave.setEnabled(false);
        AgriCloudSync.saveOrUpdateBill(requireContext(), bill, false, (online, msg) -> {
            if (isAdded()) {
                btnSave.setEnabled(true);
                Toast.makeText(requireContext(), "✅ " + bill.billId + " " + msg, Toast.LENGTH_SHORT).show();
            }
        });

        resetFields();
        if (getActivity() instanceof MainActivity) {
            ((MainActivity) getActivity()).refreshMenuLabelsAndCounts();
            ((MainActivity) getActivity()).selectNavItem(R.id.nav_work_history);
        }
    }
}
