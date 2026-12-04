package com.agriapp.fleet.util;

import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.widget.Toast;

import com.agriapp.fleet.model.Models;

import java.text.NumberFormat;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

public class FormatUtils {

    public static String formatCurrency(int amount) {
        NumberFormat nf = NumberFormat.getInstance(new Locale("en", "IN"));
        return "₹" + nf.format(Math.max(0, amount));
    }

    public static String formatDigitalTime(long totalSeconds) {
        long safe = Math.max(0, totalSeconds);
        long hrs = safe / 3600L;
        long mins = (safe % 3600L) / 60L;
        long secs = safe % 60L;
        return String.format(Locale.US, "%02d:%02d:%02d", hrs, mins, secs);
    }

    public static String formatBillDuration(long totalSeconds) {
        long roundedMins = Math.round(Math.max(0, totalSeconds) / 60.0);
        long hrs = roundedMins / 60L;
        long mins = roundedMins % 60L;
        return String.format(Locale.US, "%dh %02dm", hrs, mins);
    }

    public static int calculateAmount(long totalSeconds, int hourlyRate) {
        if (totalSeconds <= 0 || hourlyRate <= 0) return 0;
        double mins = totalSeconds / 60.0;
        return (int) Math.round((hourlyRate * mins) / 60.0);
    }

    public static String shortDateNow() {
        return new SimpleDateFormat("d MMM", Locale.ENGLISH).format(new Date());
    }

    public static String cleanNational10Digits(String rawPhone) {
        if (rawPhone == null) return "";
        String digits = rawPhone.replaceAll("\\D", "");
        if (digits.length() == 12 && digits.startsWith("91")) {
            digits = digits.substring(2);
        } else if (digits.length() == 11 && digits.startsWith("0")) {
            digits = digits.substring(1);
        }
        return digits;
    }

    public static boolean isValidIndianMobile(String rawPhone) {
        String nat = cleanNational10Digits(rawPhone);
        return nat.length() == 10 && nat.matches("^[6-9][0-9]{9}$");
    }

    public static String buildInvoiceText(Models.Bill bill, String serviceName) {
        String header = (serviceName != null && !serviceName.trim().isEmpty())
                ? serviceName.trim()
                : "Agri-App Tractor Fleet";
        StringBuilder sb = new StringBuilder();
        sb.append("🚜 *").append(header.toUpperCase(Locale.US)).append("*\n");
        sb.append("--------------------------------\n");
        sb.append("Invoice: ").append(bill.billId).append(" (").append(bill.date).append(")\n");
        sb.append("Farmer: ").append(bill.customerName).append("\n");
        sb.append("Mobile: ").append(bill.customerPhone).append("\n");
        sb.append("Implement: ").append(bill.workType).append("\n");
        sb.append("Duration: ").append(bill.durationFormatted).append("\n");
        sb.append("Rate: ").append(formatCurrency(bill.ratePerHour)).append("/hr\n");
        sb.append("Total Payable: ").append(formatCurrency(bill.totalAmount)).append("\n");
        sb.append("Status: ").append(bill.status).append("\n");
        if (bill.notes != null && !bill.notes.trim().isEmpty()) {
            sb.append("Note: ").append(bill.notes.trim()).append("\n");
        }
        sb.append("--------------------------------\nThank you!");
        return sb.toString();
    }

    public static void sendSmsInvoice(Context ctx, Models.Bill bill, String serviceName) {
        String nat = cleanNational10Digits(bill.customerPhone);
        String target = nat.length() == 10 ? "+91" + nat : (bill.customerPhone != null ? bill.customerPhone : "");
        String body = buildInvoiceText(bill, serviceName);
        try {
            Intent intent = new Intent(Intent.ACTION_SENDTO, Uri.parse("smsto:" + Uri.encode(target)));
            intent.putExtra("sms_body", body);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(intent);
        } catch (Exception e) {
            try {
                Intent fallback = new Intent(Intent.ACTION_VIEW, Uri.parse("sms:" + Uri.encode(target)));
                fallback.putExtra("sms_body", body);
                fallback.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(fallback);
            } catch (Exception ex) {
                Toast.makeText(ctx, "No SMS app found", Toast.LENGTH_SHORT).show();
            }
        }
    }

    public static void shareViaWhatsApp(Context ctx, Models.Bill bill, String serviceName) {
        String nat = cleanNational10Digits(bill.customerPhone);
        String msg = buildInvoiceText(bill, serviceName);
        String url = nat.length() == 10
                ? "https://wa.me/91" + nat + "?text=" + Uri.encode(msg)
                : "https://wa.me/?text=" + Uri.encode(msg);
        try {
            Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
            intent.setPackage("com.whatsapp");
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(intent);
        } catch (Exception e) {
            try {
                Intent fallback = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
                fallback.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(fallback);
            } catch (Exception ex) {
                shareInvoiceSystem(ctx, bill, serviceName);
            }
        }
    }

    public static void shareInvoiceSystem(Context ctx, Models.Bill bill, String serviceName) {
        Intent share = new Intent(Intent.ACTION_SEND);
        share.setType("text/plain");
        share.putExtra(Intent.EXTRA_SUBJECT, "Agri-App Invoice " + bill.billId);
        share.putExtra(Intent.EXTRA_TEXT, buildInvoiceText(bill, serviceName));
        Intent chooser = Intent.createChooser(share, "Share Invoice");
        chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        ctx.startActivity(chooser);
    }

    public static void callPhone(Context ctx, String phone) {
        if (phone == null || phone.trim().isEmpty()) return;
        try {
            Intent intent = new Intent(Intent.ACTION_DIAL, Uri.parse("tel:" + Uri.encode(phone.trim())));
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(intent);
        } catch (Exception e) {
            Toast.makeText(ctx, "Unable to open dialer", Toast.LENGTH_SHORT).show();
        }
    }
}
