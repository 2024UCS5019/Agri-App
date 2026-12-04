package com.agriapp.fleet.ui;

import android.os.Bundle;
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

import com.agriapp.fleet.MainActivity;
import com.agriapp.fleet.R;
import com.agriapp.fleet.data.AgriLocalDb;
import com.agriapp.fleet.data.SessionPrefs;
import com.agriapp.fleet.model.Models;
import com.agriapp.fleet.util.FormatUtils;

import java.util.List;

public class ProfileFleetFragment extends Fragment {

    private SessionPrefs prefs;
    private TextView tvHeroName, tvHeroRole, tvHeroEmail, tvJobs, tvRevenue, tvDrivers, tvFleetStatus;
    private EditText etName, etPhone, etTractor, etReg, etLicense;

    @Nullable
    @Override
    public View onCreateView(@NonNull LayoutInflater inflater, @Nullable ViewGroup container, @Nullable Bundle savedInstanceState) {
        return inflater.inflate(R.layout.fragment_profile_fleet, container, false);
    }

    @Override
    public void onViewCreated(@NonNull View view, @Nullable Bundle savedInstanceState) {
        prefs = new SessionPrefs(requireContext());
        tvHeroName = view.findViewById(R.id.tvPfHeroName);
        tvHeroRole = view.findViewById(R.id.tvPfHeroRole);
        tvHeroEmail = view.findViewById(R.id.tvPfHeroEmail);
        tvJobs = view.findViewById(R.id.tvPfJobsCount);
        tvRevenue = view.findViewById(R.id.tvPfRevenue);
        tvDrivers = view.findViewById(R.id.tvPfDriversCount);
        tvFleetStatus = view.findViewById(R.id.tvPfFleetStatus);
        etName = view.findViewById(R.id.etPfName);
        etPhone = view.findViewById(R.id.etPfPhone);
        etTractor = view.findViewById(R.id.etPfTractor);
        etReg = view.findViewById(R.id.etPfReg);
        etLicense = view.findViewById(R.id.etPfLicense);
        Button btnSave = view.findViewById(R.id.btnPfSave);

        btnSave.setOnClickListener(v -> saveProfile());
        reload();
    }

    public void reload() {
        if (!isAdded()) return;
        Models.User u = prefs.getUser();
        AgriLocalDb db = AgriLocalDb.getInstance(requireContext());
        String filter = (u != null && !u.isOwner()) ? u.name : null;
        List<Models.Bill> bills = db.getBills(filter);
        List<Models.Driver> drivers = db.getDrivers();

        int rev = 0;
        for (Models.Bill b : bills) rev += b.totalAmount;

        if (u != null) {
            tvHeroName.setText(u.name != null && !u.name.isEmpty() ? u.name : "Operator");
            String roleText = u.isOwner() ? "Tractor Owner" : "Tractor Driver" + (u.isProvisionedDriver ? " (Fleet Locked)" : "");
            tvHeroRole.setText(roleText);
            tvHeroEmail.setText(u.email);
            etName.setText(u.name);
            etPhone.setText(u.phone);
            etTractor.setText(!prefs.getTractorModel().isEmpty() ? prefs.getTractorModel() : u.tractorModel);
            etReg.setText(prefs.getTractorReg());
            etLicense.setText(u.licenseNumber);
        }

        tvJobs.setText(String.valueOf(bills.size()));
        tvRevenue.setText(FormatUtils.formatCurrency(rev));
        tvDrivers.setText(String.valueOf(drivers.size()));

        String model = prefs.getTractorModel().isEmpty() ? "Not configured yet" : prefs.getTractorModel();
        String reg = prefs.getTractorReg().isEmpty() ? "—" : prefs.getTractorReg();
        String drv = prefs.getAssignedDriver().isEmpty() ? (u != null ? u.name : "—") : prefs.getAssignedDriver();
        tvFleetStatus.setText("Service: " + prefs.getServiceName()
                + "\nTractor: " + model + " (" + reg + ")"
                + "\nAssigned Operator: " + drv
                + "\nStatus: " + prefs.getMachineStatus());
    }

    private void saveProfile() {
        Models.User u = prefs.getUser();
        if (u == null) return;
        String name = etName.getText().toString().trim();
        if (name.length() < 2) {
            Toast.makeText(requireContext(), "Full name is required.", Toast.LENGTH_SHORT).show();
            return;
        }
        String phone = etPhone.getText().toString().trim();
        String model = etTractor.getText().toString().trim();
        String reg = etReg.getText().toString().trim();
        String lic = etLicense.getText().toString().trim();

        u.name = name;
        u.phone = phone;
        u.tractorModel = model;
        u.licenseNumber = lic;
        prefs.saveUser(u);
        prefs.setTractorFleetFull(reg, model, name, prefs.getMachineStatus());
        AgriLocalDb.getInstance(requireContext()).saveLocalAccount(u, "");

        if (getActivity() instanceof MainActivity) {
            ((MainActivity) getActivity()).reloadUserAndHeader();
        }
        reload();
        Toast.makeText(requireContext(), "Profile & Fleet updated offline!", Toast.LENGTH_SHORT).show();
    }
}
