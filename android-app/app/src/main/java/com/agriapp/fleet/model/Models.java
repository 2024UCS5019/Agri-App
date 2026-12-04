package com.agriapp.fleet.model;

import java.util.ArrayList;
import java.util.List;

public class Models {

    public static class User {
        public String id = "";
        public String name = "";
        public String email = "";
        public String role = "Driver"; // "Owner" or "Driver"
        public boolean isProvisionedDriver = false;
        public String phone = "";
        public String tractorModel = "";
        public String licenseNumber = "";
        public String token = "";

        public boolean isOwner() {
            return !isProvisionedDriver && "Owner".equalsIgnoreCase(role);
        }
    }

    public static class Bill {
        public String localId = "";
        public String remoteId = "";
        public String billId = "";
        public String customerName = "";
        public String customerPhone = "";
        public String driverName = "";
        public String workType = "Rotavator";
        public String variant = "";
        public long durationSecs = 0;
        public String durationFormatted = "0h 00m";
        public int ratePerHour = 900;
        public int totalAmount = 0;
        public String status = "Pending"; // "Paid" or "Pending"
        public String notes = "";
        public String season = "Samba (Main Season)";
        public String location = "";
        public String date = "";
        public boolean pendingSync = true;
        public long createdAtMs = 0;

        public String effectiveId() {
            if (remoteId != null && !remoteId.trim().isEmpty()) return remoteId;
            if (localId != null && !localId.trim().isEmpty()) return localId;
            return billId;
        }
    }

    public static class Driver {
        public String localId = "";
        public String remoteId = "";
        public String name = "";
        public String phone = "";
        public String licenseNumber = "";
        public String assignedTractor = "";
        public int experienceYears = 3;
        public String status = "Available"; // "Available", "On Duty", "Inactive"
        public String address = "";
        public String driverEmail = "";
        public boolean hasLoginAccount = false;
        public int totalTrips = 0;
        public double totalHours = 0;
        public boolean pendingSync = true;

        public String effectiveId() {
            if (remoteId != null && !remoteId.trim().isEmpty()) return remoteId;
            return localId;
        }
    }

    public static class SessionTimerState {
        public boolean isRunning = false;
        public long startTimestampMs = 0;
        public long accumulatedSeconds = 0;
        public long previousDurationSecs = 0;
        public int previousAmount = 0;
        public String previousDurationFormatted = "";
        public String continuedFromBillId = "";
        public String continuedFromBillCode = "";
        public String customerName = "";
        public String customerPhone = "";
        public String selectedWork = "Rotavator";
        public String selectedTines = "9";
        public int hourlyRate = 900;
        public String season = "Samba (Main Season)";
        public String location = "";
        public String driverName = "";
        public String fieldNotes = "";
        public String paymentStatus = "Pending";
        public boolean autoSms = true;
        public String manualHours = "";
        public String manualMins = "";

        public boolean isContinuing() {
            return (continuedFromBillId != null && !continuedFromBillId.trim().isEmpty())
                    || previousDurationSecs > 0
                    || previousAmount > 0;
        }

        public long computeLiveCurrentSeconds() {
            long total = Math.max(0, accumulatedSeconds);
            if (isRunning && startTimestampMs > 0) {
                long delta = Math.max(0, (System.currentTimeMillis() - startTimestampMs) / 1000L);
                total += delta;
            }
            return total;
        }
    }

    public static class ChatMessage {
        public String id = "";
        public boolean isUser = true;
        public String question = "";
        public String answer = "";
        public List<String> steps = new ArrayList<>();
        public String cost = "";
        public String warning = "";
        public String attachmentName = "";
        public long createdAtMs = 0;
    }

    public static class WorkNote {
        public String id = "";
        public String question = "";
        public String answer = "";
        public String cost = "";
        public long createdAtMs = 0;
    }
}
