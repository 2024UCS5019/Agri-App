package com.agriapp.fleet.ui;

import android.app.AlertDialog;
import android.os.Bundle;
import android.text.InputType;
import android.view.LayoutInflater;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.CheckBox;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.fragment.app.Fragment;
import androidx.recyclerview.widget.LinearLayoutManager;
import androidx.recyclerview.widget.RecyclerView;

import com.agriapp.fleet.R;
import com.agriapp.fleet.data.AgriCloudSync;
import com.agriapp.fleet.data.AgriLocalDb;
import com.agriapp.fleet.data.SessionPrefs;
import com.agriapp.fleet.model.Models;
import com.agriapp.fleet.util.FormatUtils;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

public class DriversFragment extends Fragment {

    private TextView tvCount, tvEmpty;
    private RecyclerView rvDrivers;
    private List<Models.Driver> drivers = new ArrayList<>();
    private DriverAdapter adapter;
    private SessionPrefs prefs;

    @Nullable
    @Override
    public View onCreateView(@NonNull LayoutInflater inflater, @Nullable ViewGroup container, @Nullable Bundle savedInstanceState) {
        return inflater.inflate(R.layout.fragment_drivers, container, false);
    }

    @Override
    public void onViewCreated(@NonNull View view, @Nullable Bundle savedInstanceState) {
        prefs = new SessionPrefs(requireContext());
        tvCount = view.findViewById(R.id.tvDriversCount);
        tvEmpty = view.findViewById(R.id.tvDriversEmpty);
        rvDrivers = view.findViewById(R.id.rvDrivers);
        Button btnAdd = view.findViewById(R.id.btnAddDriver);

        adapter = new DriverAdapter();
        rvDrivers.setLayoutManager(new LinearLayoutManager(requireContext()));
        rvDrivers.setAdapter(adapter);

        btnAdd.setOnClickListener(v -> showDriverDialog(null));
        reload();
    }

    public void reload() {
        if (!isAdded()) return;
        drivers = AgriLocalDb.getInstance(requireContext()).getDrivers();
        tvCount.setText(drivers.size() + " fleet drivers");
        tvEmpty.setVisibility(drivers.isEmpty() ? View.VISIBLE : View.GONE);
        adapter.notifyDataSetChanged();
    }

    private void showDriverDialog(@Nullable Models.Driver existing) {
        Models.User owner = prefs.getUser();
        LinearLayout layout = new LinearLayout(requireContext());
        layout.setOrientation(LinearLayout.VERTICAL);
        layout.setPadding(40, 24, 40, 12);

        EditText etName = new EditText(requireContext());
        etName.setHint("Driver Full Name *");
        if (existing != null) etName.setText(existing.name);
        layout.addView(etName);

        EditText etPhone = new EditText(requireContext());
        etPhone.setHint("Phone Number *");
        etPhone.setInputType(InputType.TYPE_CLASS_PHONE);
        if (existing != null) etPhone.setText(existing.phone);
        layout.addView(etPhone);

        EditText etLicense = new EditText(requireContext());
        etLicense.setHint("Driving License Number *");
        if (existing != null) etLicense.setText(existing.licenseNumber);
        layout.addView(etLicense);

        EditText etTractor = new EditText(requireContext());
        etTractor.setHint("Assigned Tractor *");
        etTractor.setText(existing != null ? existing.assignedTractor : "Mahindra 575 DI (45 HP)");
        layout.addView(etTractor);

        CheckBox cbLogin = new CheckBox(requireContext());
        cbLogin.setText("Provision Driver-Only Login Account");
        cbLogin.setChecked(existing != null && (existing.hasLoginAccount || (existing.driverEmail != null && !existing.driverEmail.isEmpty())));
        layout.addView(cbLogin);

        EditText etEmail = new EditText(requireContext());
        etEmail.setHint("Driver Login Email");
        etEmail.setInputType(InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS);
        if (existing != null && existing.driverEmail != null) etEmail.setText(existing.driverEmail);
        layout.addView(etEmail);

        EditText etPwd = new EditText(requireContext());
        etPwd.setHint(existing != null && existing.hasLoginAccount ? "New Password (optional)" : "Password (min 6 chars)");
        etPwd.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_PASSWORD);
        layout.addView(etPwd);

        Runnable syncLoginVisibility = () -> {
            int vis = cbLogin.isChecked() ? View.VISIBLE : View.GONE;
            etEmail.setVisibility(vis);
            etPwd.setVisibility(vis);
        };
        syncLoginVisibility.run();
        cbLogin.setOnCheckedChangeListener((b, c) -> syncLoginVisibility.run());

        new AlertDialog.Builder(requireContext())
                .setTitle(existing != null ? "Edit Driver" : "Register Driver")
                .setView(layout)
                .setPositiveButton(existing != null ? "Update" : "Save", (d, w) -> {
                    String name = etName.getText().toString().trim();
                    String phone = etPhone.getText().toString().trim();
                    String dl = etLicense.getText().toString().trim().toUpperCase(Locale.US);
                    String tractor = etTractor.getText().toString().trim();
                    boolean createLogin = cbLogin.isChecked();
                    String drvEmail = etEmail.getText().toString().trim().toLowerCase(Locale.US);
                    String drvPwd = etPwd.getText().toString();
                    String ownerEmail = owner != null ? owner.email.trim().toLowerCase(Locale.US) : "";

                    if (name.isEmpty() || phone.isEmpty() || dl.isEmpty() || tractor.isEmpty()) {
                        Toast.makeText(requireContext(), "Please fill all required driver fields", Toast.LENGTH_SHORT).show();
                        return;
                    }
                    if (createLogin) {
                        if (!drvEmail.contains("@")) {
                            Toast.makeText(requireContext(), "Enter valid driver login email", Toast.LENGTH_SHORT).show();
                            return;
                        }
                        if (!ownerEmail.isEmpty() && ownerEmail.equals(drvEmail)) {
                            Toast.makeText(requireContext(), "Cannot use your own Owner email as Driver login", Toast.LENGTH_LONG).show();
                            return;
                        }
                        boolean needsPwd = existing == null || !existing.hasLoginAccount;
                        if ((needsPwd && drvPwd.length() < 6) || (!drvPwd.isEmpty() && drvPwd.length() < 6)) {
                            Toast.makeText(requireContext(), "Driver password must be at least 6 characters", Toast.LENGTH_SHORT).show();
                            return;
                        }
                    }

                    Models.Driver drv = existing != null ? existing : new Models.Driver();
                    drv.name = name;
                    drv.phone = phone;
                    drv.licenseNumber = dl;
                    drv.assignedTractor = tractor;

                    AgriCloudSync.saveDriver(
                            requireContext(),
                            drv,
                            existing != null,
                            createLogin,
                            drvEmail,
                            drvPwd,
                            ownerEmail,
                            (ok, msg) -> {
                                if (isAdded()) {
                                    reload();
                                    Toast.makeText(requireContext(), msg, Toast.LENGTH_LONG).show();
                                }
                            }
                    );
                    reload();
                })
                .setNegativeButton("Cancel", null)
                .show();
    }

    private class DriverAdapter extends RecyclerView.Adapter<DriverAdapter.VH> {
        @NonNull
        @Override
        public VH onCreateViewHolder(@NonNull ViewGroup parent, int viewType) {
            return new VH(LayoutInflater.from(parent.getContext()).inflate(R.layout.item_driver, parent, false));
        }

        @Override
        public void onBindViewHolder(@NonNull VH h, int pos) {
            Models.Driver d = drivers.get(pos);
            h.tvName.setText(d.name);
            h.tvStatus.setText(d.status);
            h.tvDetails.setText("📞 " + d.phone + " • DL: " + d.licenseNumber + "\n🚜 " + d.assignedTractor);
            if (d.driverEmail != null && !d.driverEmail.isEmpty()) {
                h.tvEmail.setText("🔒 Driver Login: " + d.driverEmail + " (Driver role only)");
                h.tvEmail.setVisibility(View.VISIBLE);
            } else {
                h.tvEmail.setVisibility(View.GONE);
            }
            h.btnCall.setOnClickListener(v -> FormatUtils.callPhone(requireContext(), d.phone));
            h.btnEdit.setOnClickListener(v -> showDriverDialog(d));
            h.btnDelete.setOnClickListener(v -> {
                AgriCloudSync.deleteDriver(requireContext(), d);
                reload();
            });
        }

        @Override
        public int getItemCount() {
            return drivers.size();
        }

        class VH extends RecyclerView.ViewHolder {
            TextView tvName, tvStatus, tvDetails, tvEmail;
            Button btnCall, btnEdit, btnDelete;
            VH(@NonNull View v) {
                super(v);
                tvName = v.findViewById(R.id.tvDrvName);
                tvStatus = v.findViewById(R.id.tvDrvStatus);
                tvDetails = v.findViewById(R.id.tvDrvDetails);
                tvEmail = v.findViewById(R.id.tvDrvLoginEmail);
                btnCall = v.findViewById(R.id.btnDrvCall);
                btnEdit = v.findViewById(R.id.btnDrvEdit);
                btnDelete = v.findViewById(R.id.btnDrvDelete);
            }
        }
    }
}
