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
import androidx.appcompat.app.AppCompatDelegate;
import androidx.fragment.app.Fragment;

import com.agriapp.fleet.MainActivity;
import com.agriapp.fleet.R;
import com.agriapp.fleet.data.SessionPrefs;
import com.agriapp.fleet.model.Models;

public class SettingsFragment extends Fragment {

    private SessionPrefs prefs;

    @Nullable
    @Override
    public View onCreateView(@NonNull LayoutInflater inflater, @Nullable ViewGroup container, @Nullable Bundle savedInstanceState) {
        return inflater.inflate(R.layout.fragment_settings, container, false);
    }

    @Override
    public void onViewCreated(@NonNull View view, @Nullable Bundle savedInstanceState) {
        prefs = new SessionPrefs(requireContext());
        Models.User user = prefs.getUser();

        TextView tvSummary = view.findViewById(R.id.tvSetProfileSummary);
        EditText etService = view.findViewById(R.id.etSetServiceName);
        EditText etModel = view.findViewById(R.id.etSetTractorModel);
        EditText etReg = view.findViewById(R.id.etSetTractorReg);
        Button btnSave = view.findViewById(R.id.btnSetSave);
        Button btnTheme = view.findViewById(R.id.btnSetTheme);
        Button btnSync = view.findViewById(R.id.btnSetSyncNow);
        Button btnLogout = view.findViewById(R.id.btnSetLogout);

        if (user != null) {
            tvSummary.setText(user.name + "\n" + user.email + "\nRole: " + (user.isOwner() ? "Tractor Owner" : "Tractor Driver"));
        }

        etService.setText(prefs.getServiceName());
        etModel.setText(prefs.getTractorModel());
        etReg.setText(prefs.getTractorReg());

        btnTheme.setText(prefs.isDarkMode() ? "☀️ Switch to Light Mode" : "🌙 Switch to Dark Mode");

        btnSave.setOnClickListener(v -> {
            prefs.setServiceName(etService.getText().toString().trim());
            prefs.setTractorConfig(etModel.getText().toString().trim(), etReg.getText().toString().trim());
            Toast.makeText(requireContext(), "Settings saved locally!", Toast.LENGTH_SHORT).show();
        });

        btnTheme.setOnClickListener(v -> {
            boolean nextDark = !prefs.isDarkMode();
            prefs.setDarkMode(nextDark);
            AppCompatDelegate.setDefaultNightMode(
                    nextDark ? AppCompatDelegate.MODE_NIGHT_YES : AppCompatDelegate.MODE_NIGHT_NO
            );
            requireActivity().recreate();
        });

        btnSync.setOnClickListener(v -> {
            if (getActivity() instanceof MainActivity) {
                ((MainActivity) getActivity()).triggerCloudSync(true);
            }
        });

        btnLogout.setOnClickListener(v -> {
            if (getActivity() instanceof MainActivity) {
                ((MainActivity) getActivity()).logoutAndReturnToLogin();
            }
        });
    }
}
