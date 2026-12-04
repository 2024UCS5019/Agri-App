package com.agriapp.fleet.ui;

import android.app.AlertDialog;
import android.os.Bundle;
import android.text.Editable;
import android.text.TextWatcher;
import android.view.LayoutInflater;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.EditText;
import android.widget.TextView;
import android.widget.Toast;

import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.fragment.app.Fragment;
import androidx.recyclerview.widget.LinearLayoutManager;
import androidx.recyclerview.widget.RecyclerView;

import com.agriapp.fleet.MainActivity;
import com.agriapp.fleet.R;
import com.agriapp.fleet.data.AgriCloudSync;
import com.agriapp.fleet.data.AgriLocalDb;
import com.agriapp.fleet.data.SessionPrefs;
import com.agriapp.fleet.model.Models;
import com.agriapp.fleet.util.FormatUtils;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

public class WorkHistoryFragment extends Fragment {

    private EditText etSearch;
    private Button btnAll, btnPaid, btnPending;
    private TextView tvCount, tvTotal, tvEmpty;
    private RecyclerView rvBills;

    private String statusFilter = "All";
    private List<Models.Bill> allBills = new ArrayList<>();
    private final List<Models.Bill> filteredBills = new ArrayList<>();
    private BillAdapter adapter;
    private SessionPrefs prefs;

    @Nullable
    @Override
    public View onCreateView(@NonNull LayoutInflater inflater, @Nullable ViewGroup container, @Nullable Bundle savedInstanceState) {
        return inflater.inflate(R.layout.fragment_work_history, container, false);
    }

    @Override
    public void onViewCreated(@NonNull View view, @Nullable Bundle savedInstanceState) {
        prefs = new SessionPrefs(requireContext());
        etSearch = view.findViewById(R.id.etSearchBills);
        btnAll = view.findViewById(R.id.btnFilterAll);
        btnPaid = view.findViewById(R.id.btnFilterPaid);
        btnPending = view.findViewById(R.id.btnFilterPending);
        tvCount = view.findViewById(R.id.tvHistoryCount);
        tvTotal = view.findViewById(R.id.tvHistoryTotal);
        tvEmpty = view.findViewById(R.id.tvHistoryEmpty);
        rvBills = view.findViewById(R.id.rvBills);

        adapter = new BillAdapter();
        rvBills.setLayoutManager(new LinearLayoutManager(requireContext()));
        rvBills.setAdapter(adapter);

        etSearch.addTextChangedListener(new TextWatcher() {
            @Override public void beforeTextChanged(CharSequence s, int start, int count, int after) {}
            @Override public void onTextChanged(CharSequence s, int start, int before, int count) { applyFilter(); }
            @Override public void afterTextChanged(Editable s) {}
        });

        btnAll.setOnClickListener(v -> { statusFilter = "All"; updateFilterButtons(); applyFilter(); });
        btnPaid.setOnClickListener(v -> { statusFilter = "Paid"; updateFilterButtons(); applyFilter(); });
        btnPending.setOnClickListener(v -> { statusFilter = "Pending"; updateFilterButtons(); applyFilter(); });

        updateFilterButtons();
        reload();
    }

    public void reload() {
        if (!isAdded()) return;
        Models.User user = prefs.getUser();
        String driverFilter = (user != null && !user.isOwner()) ? user.name : null;
        allBills = AgriLocalDb.getInstance(requireContext()).getBills(driverFilter);
        applyFilter();
        if (getActivity() instanceof MainActivity) {
            ((MainActivity) getActivity()).refreshMenuLabelsAndCounts();
        }
    }

    private void updateFilterButtons() {
        setBtnActive(btnAll, "All".equals(statusFilter));
        setBtnActive(btnPaid, "Paid".equals(statusFilter));
        setBtnActive(btnPending, "Pending".equals(statusFilter));
    }

    private void setBtnActive(Button b, boolean active) {
        b.setBackgroundTintList(android.content.res.ColorStateList.valueOf(
                getResources().getColor(active ? R.color.brand_green : R.color.card_light)));
        b.setTextColor(getResources().getColor(active ? R.color.white : R.color.text_secondary));
    }

    private void applyFilter() {
        filteredBills.clear();
        String q = etSearch.getText().toString().trim().toLowerCase(Locale.US);
        int sum = 0;
        for (Models.Bill b : allBills) {
            boolean matchStatus = "All".equals(statusFilter) || statusFilter.equalsIgnoreCase(b.status);
            boolean matchQ = q.isEmpty()
                    || (b.customerName != null && b.customerName.toLowerCase(Locale.US).contains(q))
                    || (b.customerPhone != null && b.customerPhone.toLowerCase(Locale.US).contains(q))
                    || (b.billId != null && b.billId.toLowerCase(Locale.US).contains(q));
            if (matchStatus && matchQ) {
                filteredBills.add(b);
                sum += b.totalAmount;
            }
        }
        tvCount.setText("Showing " + filteredBills.size() + " of " + allBills.size() + " entries");
        tvTotal.setText("Filtered Total: " + FormatUtils.formatCurrency(sum));
        tvEmpty.setVisibility(filteredBills.isEmpty() ? View.VISIBLE : View.GONE);
        adapter.notifyDataSetChanged();
    }

    private void showShareOptions(Models.Bill bill) {
        String serviceName = prefs.getServiceName();
        String[] opts = {"WhatsApp Invoice", "SMS Invoice", "Share / Other Apps", "Edit Note"};
        new AlertDialog.Builder(requireContext())
                .setTitle("Invoice " + bill.billId)
                .setItems(opts, (d, which) -> {
                    if (which == 0) FormatUtils.shareViaWhatsApp(requireContext(), bill, serviceName);
                    else if (which == 1) FormatUtils.sendSmsInvoice(requireContext(), bill, serviceName);
                    else if (which == 2) FormatUtils.shareInvoiceSystem(requireContext(), bill, serviceName);
                    else showEditNoteDialog(bill);
                })
                .show();
    }

    private void showEditNoteDialog(Models.Bill bill) {
        EditText input = new EditText(requireContext());
        input.setText(bill.notes != null ? bill.notes : "");
        input.setHint("Payment / due reminder note...");
        new AlertDialog.Builder(requireContext())
                .setTitle("Edit Note for " + bill.customerName)
                .setView(input)
                .setPositiveButton("Save", (d, w) -> {
                    bill.notes = input.getText().toString().trim();
                    AgriCloudSync.saveOrUpdateBill(requireContext(), bill, true, (ok, msg) -> reload());
                    reload();
                    Toast.makeText(requireContext(), "Note saved", Toast.LENGTH_SHORT).show();
                })
                .setNegativeButton("Cancel", null)
                .show();
    }

    private class BillAdapter extends RecyclerView.Adapter<BillAdapter.VH> {
        @NonNull
        @Override
        public VH onCreateViewHolder(@NonNull ViewGroup parent, int viewType) {
            View v = LayoutInflater.from(parent.getContext()).inflate(R.layout.item_bill, parent, false);
            return new VH(v);
        }

        @Override
        public void onBindViewHolder(@NonNull VH h, int pos) {
            Models.Bill b = filteredBills.get(pos);
            h.tvBillId.setText(b.billId + " • " + b.date + (b.pendingSync ? " (Offline)" : ""));
            h.tvAmount.setText(FormatUtils.formatCurrency(b.totalAmount));
            h.tvCustomer.setText(b.customerName + " (" + b.customerPhone + ")");
            h.tvMeta.setText(b.workType + " • " + b.durationFormatted + " • " + FormatUtils.formatCurrency(b.ratePerHour) + "/hr");
            if (b.notes != null && !b.notes.trim().isEmpty()) {
                h.tvNote.setText("📝 " + b.notes);
                h.tvNote.setVisibility(View.VISIBLE);
            } else {
                h.tvNote.setVisibility(View.GONE);
            }

            boolean isPaid = "Paid".equalsIgnoreCase(b.status);
            h.btnStatus.setText(isPaid ? "● Paid" : "● Pending");
            h.btnStatus.setTextColor(getResources().getColor(isPaid ? R.color.brand_green : R.color.amber_accent));
            h.btnStatus.setOnClickListener(v -> {
                b.status = isPaid ? "Pending" : "Paid";
                AgriCloudSync.saveOrUpdateBill(requireContext(), b, true, (ok, msg) -> reload());
                applyFilter();
            });

            h.btnContinue.setOnClickListener(v -> {
                if (getActivity() instanceof MainActivity) {
                    ((MainActivity) getActivity()).continueWorkOnBill(b);
                }
            });

            h.btnShare.setOnClickListener(v -> showShareOptions(b));

            h.btnDelete.setOnClickListener(v -> new AlertDialog.Builder(requireContext())
                    .setTitle("Delete " + b.billId + "?")
                    .setMessage("Remove this bill permanently?")
                    .setPositiveButton("Delete", (d, w) -> {
                        AgriCloudSync.deleteBill(requireContext(), b);
                        reload();
                        Toast.makeText(requireContext(), "Deleted", Toast.LENGTH_SHORT).show();
                    })
                    .setNegativeButton("Cancel", null)
                    .show());
        }

        @Override
        public int getItemCount() {
            return filteredBills.size();
        }

        class VH extends RecyclerView.ViewHolder {
            TextView tvBillId, tvAmount, tvCustomer, tvMeta, tvNote;
            Button btnStatus, btnContinue, btnShare, btnDelete;
            VH(@NonNull View v) {
                super(v);
                tvBillId = v.findViewById(R.id.tvItemBillId);
                tvAmount = v.findViewById(R.id.tvItemAmount);
                tvCustomer = v.findViewById(R.id.tvItemCustomer);
                tvMeta = v.findViewById(R.id.tvItemMeta);
                tvNote = v.findViewById(R.id.tvItemNote);
                btnStatus = v.findViewById(R.id.btnItemStatus);
                btnContinue = v.findViewById(R.id.btnItemContinue);
                btnShare = v.findViewById(R.id.btnItemShare);
                btnDelete = v.findViewById(R.id.btnItemDelete);
            }
        }
    }
}
