package com.agriapp.fleet.ui;

import android.media.AudioManager;
import android.media.ToneGenerator;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.text.Editable;
import android.text.TextWatcher;
import android.view.LayoutInflater;
import android.view.View;
import android.view.ViewGroup;
import android.widget.AdapterView;
import android.widget.ArrayAdapter;
import android.widget.Button;
import android.widget.CheckBox;
import android.widget.EditText;
import android.widget.LinearLayout;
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
import com.google.android.material.card.MaterialCardView;

import java.util.Random;

public class NewBillFragment extends Fragment {

    private static final String[] IMPLEMENTS = {
            "Rotavator", "Combine Harvest", "Disc Cultivator", "Laser Leveller", "Spring Cultivator"
    };
    private static final int[] DEFAULT_RATES = {900, 1400, 950, 1200, 850};
    private static final String[] TINES = {"5", "9", "13"};
    private static final String[] SEASONS = {
            "Samba (Main Season)", "Kuruvai (Jun–Aug)", "Navarai (Jan–Apr)", "Summer / Off-Season"
    };

    private SessionPrefs prefs;
    private Models.SessionTimerState state;
    private boolean workEnded = false;
    private boolean suppressRateAutoChange = false;

    private MaterialCardView cardContinueBanner;
    private LinearLayout layoutBreakdownStrip, layoutSpringTines;
    private TextView tvContinueTitle, tvContinueSummary, tvTimerStatusBadge, tvDigitalClock, tvClockSub;
    private TextView tvPrevBox, tvCurrBox, tvTotalBox, tvDigitCount, tvSummaryPayable;
    private EditText etFarmerName, etFarmerPhone, etHourlyRate, etDriverName, etLocation, etFieldNotes;
    private EditText etManualHours, etManualMins;
    private Spinner spinnerImplement, spinnerSpringTines, spinnerSeason;
    private Button btnStart, btnStop, btnEnd, btnReset, btnExitContinue, btnPending, btnPaid, btnSave;
    private CheckBox cbAutoSms;

    private final Handler handler = new Handler(Looper.getMainLooper());
    private final Runnable ticker = new Runnable() {
        @Override
        public void run() {
            updateClockUi();
            if (state != null && state.isRunning) {
                handler.postDelayed(this, 1000L);
            }
        }
    };

    @Nullable
    @Override
    public View onCreateView(@NonNull LayoutInflater inflater, @Nullable ViewGroup container, @Nullable Bundle savedInstanceState) {
        return inflater.inflate(R.layout.fragment_new_bill, container, false);
    }

    @Override
    public void onViewCreated(@NonNull View view, @Nullable Bundle savedInstanceState) {
        prefs = new SessionPrefs(requireContext());
        Models.User user = prefs.getUser();

        cardContinueBanner = view.findViewById(R.id.cardContinueBanner);
        layoutBreakdownStrip = view.findViewById(R.id.layoutBreakdownStrip);
        layoutSpringTines = view.findViewById(R.id.layoutSpringTines);
        tvContinueTitle = view.findViewById(R.id.tvContinueTitle);
        tvContinueSummary = view.findViewById(R.id.tvContinueSummary);
        tvTimerStatusBadge = view.findViewById(R.id.tvTimerStatusBadge);
        tvDigitalClock = view.findViewById(R.id.tvDigitalClock);
        tvClockSub = view.findViewById(R.id.tvClockSub);
        tvPrevBox = view.findViewById(R.id.tvPrevBox);
        tvCurrBox = view.findViewById(R.id.tvCurrBox);
        tvTotalBox = view.findViewById(R.id.tvTotalBox);
        tvDigitCount = view.findViewById(R.id.tvDigitCount);
        tvSummaryPayable = view.findViewById(R.id.tvSummaryPayable);

        etFarmerName = view.findViewById(R.id.etFarmerName);
        etFarmerPhone = view.findViewById(R.id.etFarmerPhone);
        etHourlyRate = view.findViewById(R.id.etHourlyRate);
        etDriverName = view.findViewById(R.id.etDriverName);
        etLocation = view.findViewById(R.id.etLocation);
        etFieldNotes = view.findViewById(R.id.etFieldNotes);
        etManualHours = view.findViewById(R.id.etManualHours);
        etManualMins = view.findViewById(R.id.etManualMins);
        spinnerImplement = view.findViewById(R.id.spinnerImplement);
        spinnerSpringTines = view.findViewById(R.id.spinnerSpringTines);
        spinnerSeason = view.findViewById(R.id.spinnerSeason);

        view.findViewById(R.id.btnRate850).setOnClickListener(v -> etHourlyRate.setText("850"));
        view.findViewById(R.id.btnRate900).setOnClickListener(v -> etHourlyRate.setText("900"));
        view.findViewById(R.id.btnRate1000).setOnClickListener(v -> etHourlyRate.setText("1000"));
        view.findViewById(R.id.btnRate1200).setOnClickListener(v -> etHourlyRate.setText("1200"));
        view.findViewById(R.id.btnRate1400).setOnClickListener(v -> etHourlyRate.setText("1400"));

        btnStart = view.findViewById(R.id.btnStartWork);
        btnStop = view.findViewById(R.id.btnStopWork);
        btnEnd = view.findViewById(R.id.btnEndWork);
        btnReset = view.findViewById(R.id.btnResetTimer);
        btnExitContinue = view.findViewById(R.id.btnExitContinue);
        btnPending = view.findViewById(R.id.btnPayPending);
        btnPaid = view.findViewById(R.id.btnPayPaid);
        btnSave = view.findViewById(R.id.btnSaveInvoice);
        cbAutoSms = view.findViewById(R.id.cbAutoSms);

        spinnerImplement.setAdapter(new ArrayAdapter<>(requireContext(), android.R.layout.simple_spinner_dropdown_item, IMPLEMENTS));
        spinnerSpringTines.setAdapter(new ArrayAdapter<>(requireContext(), android.R.layout.simple_spinner_dropdown_item, new String[]{"5 Spring", "9 Spring", "13 Spring"}));
        spinnerSeason.setAdapter(new ArrayAdapter<>(requireContext(), android.R.layout.simple_spinner_dropdown_item, SEASONS));

        state = prefs.getTimerState();
        if (state == null) {
            state = createFreshTimerState(user);
        }

        populateFieldsFromState(user);
        attachListeners();
        updateClockUi();
    }

    @Override
    public void onResume() {
        super.onResume();
        if (state != null && state.isRunning) {
            handler.removeCallbacks(ticker);
            handler.post(ticker);
        }
    }

    @Override
    public void onPause() {
        super.onPause();
        handler.removeCallbacks(ticker);
        persistFormToState();
    }

    @Override
    public void onDestroyView() {
        super.onDestroyView();
        handler.removeCallbacksAndMessages(null);
    }

    private void populateFieldsFromState(Models.User user) {
        suppressRateAutoChange = true;
        etFarmerName.setText(state.customerName);
        etFarmerPhone.setText(state.customerPhone);
        etLocation.setText(state.location);
        etFieldNotes.setText(state.fieldNotes);
        etManualHours.setText(state.manualHours);
        etManualMins.setText(state.manualMins);
        cbAutoSms.setChecked(state.autoSms);

        if (user != null && !user.isOwner()) {
            etDriverName.setText(user.name);
            etDriverName.setEnabled(false);
        } else {
            etDriverName.setText(!state.driverName.isEmpty() ? state.driverName : (user != null ? user.name : ""));
            etDriverName.setEnabled(true);
        }

        int impIndex = 0;
        for (int i = 0; i < IMPLEMENTS.length; i++) {
            if (IMPLEMENTS[i].equalsIgnoreCase(state.selectedWork)) {
                impIndex = i;
                break;
            }
        }
        spinnerImplement.setSelection(impIndex);
        layoutSpringTines.setVisibility("Spring Cultivator".equalsIgnoreCase(state.selectedWork) ? View.VISIBLE : View.GONE);

        int tineIdx = 1;
        for (int i = 0; i < TINES.length; i++) {
            if (TINES[i].equals(state.selectedTines)) {
                tineIdx = i;
                break;
            }
        }
        spinnerSpringTines.setSelection(tineIdx);

        int seasonIdx = 0;
        if (state.season != null && !state.season.isEmpty()) {
            for (int i = 0; i < SEASONS.length; i++) {
                if (SEASONS[i].equalsIgnoreCase(state.season)) {
                    seasonIdx = i;
                    break;
                }
            }
        }
        spinnerSeason.setSelection(seasonIdx);

        etHourlyRate.setText(String.valueOf(state.hourlyRate > 0 ? state.hourlyRate : prefs.getDefaultRate()));
        updatePaymentButtons();
        updatePhoneDigitCounter();
    }

    private void attachListeners() {
        etFarmerPhone.addTextChangedListener(new TextWatcher() {
            @Override public void beforeTextChanged(CharSequence s, int start, int count, int after) {}
            @Override public void onTextChanged(CharSequence s, int start, int before, int count) { updatePhoneDigitCounter(); }
            @Override public void afterTextChanged(Editable s) {}
        });

        TextWatcher calcWatcher = new TextWatcher() {
            @Override public void beforeTextChanged(CharSequence s, int start, int count, int after) {}
            @Override public void onTextChanged(CharSequence s, int start, int before, int count) {
                workEnded = false;
                updateClockUi();
            }
            @Override public void afterTextChanged(Editable s) {}
        };
        etManualHours.addTextChangedListener(calcWatcher);
        etManualMins.addTextChangedListener(calcWatcher);
        etHourlyRate.addTextChangedListener(calcWatcher);

        spinnerImplement.setOnItemSelectedListener(new AdapterView.OnItemSelectedListener() {
            @Override
            public void onItemSelected(AdapterView<?> parent, View view, int pos, long id) {
                if (suppressRateAutoChange) {
                    suppressRateAutoChange = false;
                    return;
                }
                state.selectedWork = IMPLEMENTS[pos];
                layoutSpringTines.setVisibility("Spring Cultivator".equals(state.selectedWork) ? View.VISIBLE : View.GONE);
                etHourlyRate.setText(String.valueOf(DEFAULT_RATES[pos]));
                updateClockUi();
            }
            @Override public void onNothingSelected(AdapterView<?> parent) {}
        });

        spinnerSpringTines.setOnItemSelectedListener(new AdapterView.OnItemSelectedListener() {
            @Override
            public void onItemSelected(AdapterView<?> parent, View view, int pos, long id) {
                state.selectedTines = TINES[pos];
            }
            @Override public void onNothingSelected(AdapterView<?> parent) {}
        });

        spinnerSeason.setOnItemSelectedListener(new AdapterView.OnItemSelectedListener() {
            @Override
            public void onItemSelected(AdapterView<?> parent, View view, int pos, long id) {
                state.season = SEASONS[pos];
            }
            @Override public void onNothingSelected(AdapterView<?> parent) {}
        });

        btnStart.setOnClickListener(v -> startWork());
        btnStop.setOnClickListener(v -> pauseWork());
        btnEnd.setOnClickListener(v -> endWork());
        btnReset.setOnClickListener(v -> resetTimer());
        btnExitContinue.setOnClickListener(v -> cancelContinueMode());

        btnPending.setOnClickListener(v -> {
            state.paymentStatus = "Pending";
            updatePaymentButtons();
        });
        btnPaid.setOnClickListener(v -> {
            state.paymentStatus = "Paid";
            updatePaymentButtons();
        });
        btnSave.setOnClickListener(v -> saveInvoice());
    }

    private void updatePhoneDigitCounter() {
        String nat = FormatUtils.cleanNational10Digits(etFarmerPhone.getText().toString());
        boolean ok = FormatUtils.isValidIndianMobile(etFarmerPhone.getText().toString());
        tvDigitCount.setText(nat.length() + "/10");
        tvDigitCount.setTextColor(getResources().getColor(ok ? R.color.brand_green : R.color.rose_accent));
    }

    private void updatePaymentButtons() {
        boolean isPaid = "Paid".equalsIgnoreCase(state.paymentStatus);
        btnPaid.setBackgroundTintList(android.content.res.ColorStateList.valueOf(
                getResources().getColor(isPaid ? R.color.brand_green : R.color.card_light)));
        btnPaid.setTextColor(getResources().getColor(isPaid ? R.color.white : R.color.text_secondary));
        btnPending.setBackgroundTintList(android.content.res.ColorStateList.valueOf(
                getResources().getColor(!isPaid ? R.color.amber_accent : R.color.card_light)));
        btnPending.setTextColor(getResources().getColor(!isPaid ? R.color.white : R.color.text_secondary));
    }

    private void persistFormToState() {
        if (state == null || etFarmerName == null) return;
        state.customerName = etFarmerName.getText().toString().trim();
        state.customerPhone = etFarmerPhone.getText().toString().trim();
        state.driverName = etDriverName.getText().toString().trim();
        state.location = etLocation.getText().toString().trim();
        state.fieldNotes = etFieldNotes.getText().toString().trim();
        state.manualHours = etManualHours.getText().toString().trim();
        state.manualMins = etManualMins.getText().toString().trim();
        state.autoSms = cbAutoSms.isChecked();
        try {
            int rate = Integer.parseInt(etHourlyRate.getText().toString().trim());
            if (rate > 0) state.hourlyRate = rate;
        } catch (Exception ignored) {
        }
        prefs.saveTimerState(state);
    }

    private long getManualSeconds() {
        long h = 0;
        long m = 0;
        try {
            String sh = etManualHours.getText().toString().trim();
            if (!sh.isEmpty()) h = Long.parseLong(sh);
        } catch (Exception ignored) {}
        try {
            String sm = etManualMins.getText().toString().trim();
            if (!sm.isEmpty()) m = Long.parseLong(sm);
        } catch (Exception ignored) {}
        return Math.max(0, h) * 3600L + Math.max(0, m) * 60L;
    }

    private int getCurrentRate() {
        try {
            int r = Integer.parseInt(etHourlyRate.getText().toString().trim());
            return r > 0 ? r : 900;
        } catch (Exception e) {
            return 900;
        }
    }

    private void updateClockUi() {
        if (state == null || !isAdded()) return;
        long liveTimer = state.computeLiveCurrentSeconds();
        long currentTotal = liveTimer + getManualSeconds();
        int rate = getCurrentRate();
        int currentAmount = FormatUtils.calculateAmount(currentTotal, rate);

        long combinedSecs = state.previousDurationSecs + currentTotal;
        int combinedAmount = state.previousAmount + currentAmount;

        boolean continuing = state.isContinuing();
        cardContinueBanner.setVisibility(continuing ? View.VISIBLE : View.GONE);
        layoutBreakdownStrip.setVisibility(continuing ? View.VISIBLE : View.GONE);

        if (continuing) {
            tvContinueTitle.setText("Continuing Work " + state.continuedFromBillCode + " • " + etFarmerName.getText().toString().trim());
            String prevFmt = (state.previousDurationFormatted != null && !state.previousDurationFormatted.isEmpty())
                    ? state.previousDurationFormatted
                    : FormatUtils.formatBillDuration(state.previousDurationSecs);
            tvContinueSummary.setText("Prev: " + prevFmt + " (" + FormatUtils.formatCurrency(state.previousAmount)
                    + ") + Curr: " + FormatUtils.formatBillDuration(currentTotal) + " (" + FormatUtils.formatCurrency(currentAmount)
                    + ") = " + FormatUtils.formatCurrency(combinedAmount));
            tvPrevBox.setText(prevFmt + "\n" + FormatUtils.formatCurrency(state.previousAmount));
            tvCurrBox.setText(FormatUtils.formatBillDuration(currentTotal) + "\n" + FormatUtils.formatCurrency(currentAmount));
            tvTotalBox.setText(FormatUtils.formatBillDuration(combinedSecs) + "\n" + FormatUtils.formatCurrency(combinedAmount));
        }

        tvDigitalClock.setText(FormatUtils.formatDigitalTime(continuing ? currentTotal : combinedSecs));
        tvClockSub.setText("Total: " + FormatUtils.formatBillDuration(combinedSecs)
                + " • " + FormatUtils.formatCurrency(rate) + "/hr • " + FormatUtils.formatCurrency(combinedAmount));
        if (tvSummaryPayable != null) {
            tvSummaryPayable.setText(FormatUtils.formatCurrency(combinedAmount));
        }

        if (workEnded) {
            tvTimerStatusBadge.setText("Work Ended");
        } else if (state.isRunning) {
            tvTimerStatusBadge.setText("LIVE RUNNING");
        } else if (currentTotal > 0) {
            tvTimerStatusBadge.setText("Paused");
        } else {
            tvTimerStatusBadge.setText("Stopped");
        }

        boolean locked = state.isRunning;
        etFarmerName.setEnabled(!locked);
        etFarmerPhone.setEnabled(!locked);
        etHourlyRate.setEnabled(!locked);
        spinnerImplement.setEnabled(!locked);
        spinnerSpringTines.setEnabled(!locked);
        etManualHours.setEnabled(!locked && liveTimer == 0);
        etManualMins.setEnabled(!locked && liveTimer == 0);
        btnStart.setEnabled(!locked);
        btnStop.setEnabled(locked);
        btnReset.setEnabled(!locked);
        btnExitContinue.setEnabled(!locked);
        if (workEnded) {
            btnSave.setText("Save & Dispatch Invoice →");
            btnSave.setBackgroundTintList(android.content.res.ColorStateList.valueOf(
                    getResources().getColor(R.color.brand_green)));
        } else {
            btnSave.setText("🔒 Click \"End Work\" Above to Unlock Invoice");
            btnSave.setBackgroundTintList(android.content.res.ColorStateList.valueOf(
                    getResources().getColor(R.color.text_secondary)));
        }
    }

    private boolean validateFarmer() {
        String name = etFarmerName.getText().toString().trim();
        String phone = etFarmerPhone.getText().toString().trim();
        if (name.length() < 2) {
            Toast.makeText(requireContext(), "Farmer Name is required (min 2 chars)", Toast.LENGTH_SHORT).show();
            return false;
        }
        if (!FormatUtils.isValidIndianMobile(phone)) {
            Toast.makeText(requireContext(), "Enter valid 10-digit Indian mobile number", Toast.LENGTH_SHORT).show();
            return false;
        }
        return true;
    }

    private void startWork() {
        if (!validateFarmer()) return;
        state.isRunning = true;
        state.startTimestampMs = System.currentTimeMillis();
        workEnded = false;
        persistFormToState();
        updateClockUi();
        handler.removeCallbacks(ticker);
        handler.post(ticker);
        playTimerBeep();
        if (getActivity() instanceof MainActivity) ((MainActivity) getActivity()).refreshTimerHud();
        Toast.makeText(requireContext(), "⚡ Tractor timer started!", Toast.LENGTH_SHORT).show();
    }

    private void pauseWork() {
        if (!state.isRunning) return;
        state.accumulatedSeconds = state.computeLiveCurrentSeconds();
        state.startTimestampMs = 0;
        state.isRunning = false;
        persistFormToState();
        handler.removeCallbacks(ticker);
        updateClockUi();
        playTimerBeep();
        if (getActivity() instanceof MainActivity) ((MainActivity) getActivity()).refreshTimerHud();
        Toast.makeText(requireContext(), "⏸️ Work paused", Toast.LENGTH_SHORT).show();
    }

    private void playTimerBeep() {
        if (!prefs.isAudioAlertEnabled()) return;
        try {
            ToneGenerator tg = new ToneGenerator(AudioManager.STREAM_NOTIFICATION, 70);
            tg.startTone(ToneGenerator.TONE_PROP_BEEP, 150);
            handler.postDelayed(tg::release, 300L);
        } catch (Exception ignored) {}
    }

    private Models.SessionTimerState createFreshTimerState(Models.User u) {
        Models.SessionTimerState s = new Models.SessionTimerState();
        s.driverName = u != null ? u.name : "Operator";
        s.selectedWork = prefs.getDefaultImplement();
        s.hourlyRate = prefs.getDefaultRate();
        return s;
    }

    private void endWork() {
        if (!validateFarmer()) return;
        long liveTimer = state.computeLiveCurrentSeconds();
        long currentTotal = liveTimer + getManualSeconds();
        long combinedSecs = state.previousDurationSecs + currentTotal;

        if (state.isContinuing() && currentTotal <= 0) {
            Toast.makeText(requireContext(), "Start the timer or enter extra manual hours/minutes first", Toast.LENGTH_SHORT).show();
            return;
        }
        if (combinedSecs <= 0) {
            Toast.makeText(requireContext(), "Run timer or enter manual hours/minutes first", Toast.LENGTH_SHORT).show();
            return;
        }

        state.accumulatedSeconds = liveTimer;
        state.startTimestampMs = 0;
        state.isRunning = false;
        workEnded = true;
        persistFormToState();
        handler.removeCallbacks(ticker);
        updateClockUi();
        if (getActivity() instanceof MainActivity) ((MainActivity) getActivity()).refreshTimerHud();

        if (workEnded) {
            playTimerBeep();
        }
        if (cbAutoSms.isChecked()) {
            Models.Bill preview = buildBillPayload(combinedSecs, FormatUtils.calculateAmount(currentTotal, getCurrentRate()) + state.previousAmount);
            FormatUtils.sendSmsInvoice(requireContext(), preview, prefs.getServiceName());
        } else {
            Toast.makeText(requireContext(), "🏁 Work ended! Tap Save Invoice below.", Toast.LENGTH_SHORT).show();
        }
    }

    private void resetTimer() {
        state.isRunning = false;
        state.startTimestampMs = 0;
        state.accumulatedSeconds = 0;
        state.manualHours = "";
        state.manualMins = "";
        etManualHours.setText("");
        etManualMins.setText("");
        workEnded = false;
        if (!state.isContinuing()) {
            prefs.clearTimerState();
        } else {
            prefs.saveTimerState(state);
        }
        handler.removeCallbacks(ticker);
        updateClockUi();
        if (getActivity() instanceof MainActivity) ((MainActivity) getActivity()).refreshTimerHud();
        Toast.makeText(requireContext(), state.isContinuing() ? "Current timer reset (previous work preserved)" : "Timer reset to 00:00:00", Toast.LENGTH_SHORT).show();
    }

    private void cancelContinueMode() {
        prefs.clearTimerState();
        Models.User u = prefs.getUser();
        state = createFreshTimerState(u);
        workEnded = false;
        populateFieldsFromState(u);
        updateClockUi();
        if (getActivity() instanceof MainActivity) ((MainActivity) getActivity()).refreshTimerHud();
    }

    private Models.Bill buildBillPayload(long combinedSecs, int combinedAmount) {
        Models.Bill bill = new Models.Bill();
        boolean isUpdate = state.continuedFromBillId != null && !state.continuedFromBillId.trim().isEmpty();
        if (isUpdate) {
            bill.localId = state.continuedFromBillId;
            bill.remoteId = state.continuedFromBillId;
        }
        bill.billId = (state.continuedFromBillCode != null && !state.continuedFromBillCode.trim().isEmpty())
                ? state.continuedFromBillCode
                : "#" + prefs.getInvoicePrefix() + (10000 + new Random().nextInt(90000));
        bill.customerName = etFarmerName.getText().toString().trim();
        bill.customerPhone = "+91" + FormatUtils.cleanNational10Digits(etFarmerPhone.getText().toString());
        bill.driverName = etDriverName.getText().toString().trim();
        String work = state.selectedWork;
        if ("Spring Cultivator".equals(work)) {
            bill.workType = work + " (" + state.selectedTines + " Spring)";
            bill.variant = state.selectedTines + " Spring";
        } else {
            bill.workType = work;
            bill.variant = "";
        }
        bill.durationSecs = combinedSecs;
        bill.durationFormatted = FormatUtils.formatBillDuration(combinedSecs);
        bill.ratePerHour = getCurrentRate();
        bill.totalAmount = combinedAmount;
        bill.status = state.paymentStatus;
        bill.notes = etFieldNotes.getText().toString().trim();
        bill.season = state.season;
        bill.location = etLocation.getText().toString().trim();
        bill.date = FormatUtils.shortDateNow();
        bill.createdAtMs = System.currentTimeMillis();
        return bill;
    }

    private void saveInvoice() {
        if (!validateFarmer()) return;
        long liveTimer = state.computeLiveCurrentSeconds();
        long currentTotal = liveTimer + getManualSeconds();
        long combinedSecs = state.previousDurationSecs + currentTotal;
        if (state.isContinuing() && currentTotal <= 0) {
            Toast.makeText(requireContext(), "Add new timer or manual duration first", Toast.LENGTH_SHORT).show();
            return;
        }
        if (combinedSecs <= 0) {
            Toast.makeText(requireContext(), "Run timer or enter manual hours/minutes", Toast.LENGTH_SHORT).show();
            return;
        }
        if (!workEnded) {
            Toast.makeText(requireContext(), "Please tap End Work before saving invoice", Toast.LENGTH_SHORT).show();
            return;
        }

        int currentAmt = FormatUtils.calculateAmount(currentTotal, getCurrentRate());
        int combinedAmt = state.previousAmount + currentAmt;
        Models.Bill bill = buildBillPayload(combinedSecs, combinedAmt);
        boolean isUpdate = state.continuedFromBillId != null && !state.continuedFromBillId.trim().isEmpty();

        btnSave.setEnabled(false);
        AgriCloudSync.saveOrUpdateBill(requireContext(), bill, isUpdate, (online, msg) -> {
            if (isAdded()) {
                btnSave.setEnabled(true);
                Toast.makeText(requireContext(), "✅ " + bill.billId + " " + msg, Toast.LENGTH_SHORT).show();
            }
        });

        // Clear session and form cleanly for next customer
        prefs.clearTimerState();
        Models.User u = prefs.getUser();
        state = createFreshTimerState(u);
        workEnded = false;
        populateFieldsFromState(u);
        updateClockUi();
        if (getActivity() instanceof MainActivity) {
            ((MainActivity) getActivity()).refreshTimerHud();
            ((MainActivity) getActivity()).refreshMenuLabelsAndCounts();
            ((MainActivity) getActivity()).selectNavItem(R.id.nav_work_history);
        }
    }
}
