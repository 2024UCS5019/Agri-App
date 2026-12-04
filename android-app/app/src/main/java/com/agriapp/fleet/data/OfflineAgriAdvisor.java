package com.agriapp.fleet.data;

import com.agriapp.fleet.model.Models;

import java.util.Locale;

/**
 * Built-in Offline Agricultural & Tractor Expert Advisor.
 * Ensures AI Chat always returns practical field guidance even with zero internet connectivity.
 */
public class OfflineAgriAdvisor {

    public static Models.ChatMessage buildOfflineReply(String question, String attachmentName) {
        String q = (question != null ? question : "").toLowerCase(Locale.US);
        Models.ChatMessage msg = new Models.ChatMessage();
        msg.isUser = false;
        msg.createdAtMs = System.currentTimeMillis();

        if (q.contains("diesel") || q.contains("rpm") || q.contains("fuel") || q.contains("mileage")) {
            msg.answer = "Operate at 1,650–1,750 RPM in 2nd Low (L2) gear for rotavator work and 3rd Low (L3) for 9-tine cultivator to reduce diesel burn by 12–15%.";
            msg.steps.add("Set hand throttle around 1,700 RPM instead of full 2,200 RPM.");
            msg.steps.add("Use 540 PTO mode cleanly and avoid unnecessary headland idling.");
            msg.steps.add("Clean outer air filter dust every 8–10 field hours.");
            msg.cost = "₹320 – ₹450 diesel/hr (saves ~₹500/day)";
            msg.warning = "Avoid black exhaust smoke under load — shift one gear lower to protect injectors.";
        } else if (q.contains("rate") || q.contains("bill") || q.contains("price") || q.contains("acre") || q.contains("hour")) {
            msg.answer = "Standard Tamil Nadu tractor billing rates balance diesel cost (~₹95/L), implement blade wear, and driver wage.";
            msg.steps.add("Rotavator (5ft–6ft): ₹900 – ₹1,000/hr (puddling may add ₹50/hr).");
            msg.steps.add("Spring Cultivator (5/9/13 Tines): ₹800 – ₹900/hr.");
            msg.steps.add("Disc Plough / Cultivator: ₹950 – ₹1,100/hr; Laser Leveller: ₹1,200 – ₹1,400/hr.");
            msg.steps.add("Combine Harvester: ₹1,400 – ₹2,200/hr depending on crop lodging.");
            msg.cost = "₹850 – ₹1,400/hr depending on attachment";
            msg.warning = "Always verify farmer mobile number before starting the work timer.";
        } else if (q.contains("oil") || q.contains("radiator") || q.contains("service") || q.contains("maintenance") || q.contains("tyre")) {
            msg.answer = "Service 15W-40 engine oil and fuel filters every 250–300 working hours, and blow out radiator chaff daily before field dispatch.";
            msg.steps.add("Check engine oil dipstick and coolant reservoir every morning.");
            msg.steps.add("Clean air pre-cleaner bowl & radiator mesh after dusty tilling.");
            msg.steps.add("Maintain front 28–32 PSI and rear 14–18 PSI tyre pressure for traction.");
            msg.cost = "₹2,800 – ₹4,500 per 250-hour scheduled service";
            msg.warning = "Never open a hot radiator cap while steam or boiling is visible.";
        } else if (q.contains("paddy") || q.contains("rice") || q.contains("puddling") || q.contains("rotavator")) {
            msg.answer = "For paddy wet-field preparation, 2 passes with a 6ft rotavator after 1 initial chisel/cultivator pass creates a level 12–15 cm puddle bed.";
            msg.steps.add("Run 1 dry cultivator pass before flooding to break hardpan.");
            msg.steps.add("Keep 3–5 cm standing water and make 2 smooth rotavator passes.");
            msg.steps.add("Fit half-cage wheels in deep clay fields to prevent wheel slip.");
            msg.cost = "₹2,200 – ₹3,000 per acre (2–3 hrs total tractor work)";
            msg.warning = "Check rotavator L-blade bolts & gearbox oil seal before entering flooded fields.";
        } else if (attachmentName != null && !attachmentName.trim().isEmpty()) {
            msg.answer = "Attached file '" + attachmentName + "' saved offline. Reconnect to internet to run deep cloud AI vision/PDF inspection on this attachment, or add specific crop/tractor symptoms in text.";
            msg.steps.add("Describe leaf spots, soil moisture, or tractor warning lights in your question.");
            msg.steps.add("Reconnect to mobile data / Wi-Fi and resend for full AI image/file analysis.");
            msg.cost = "Offline note stored locally";
            msg.warning = "For chemical pesticide sprays, always confirm dosage with your local agri officer.";
        } else {
            msg.answer = "For balanced field tillage and crop yield, match implement depth (12–18 cm) to soil moisture, keep engine RPM in the 1,650–1,750 torque band, and record exact hours in Agri-App.";
            msg.steps.add("Ask about specific implements (Rotavator, Cultivator, Harvest, Laser Leveller).");
            msg.steps.add("Ask about diesel saving RPM/gear, seasonal billing rates, or tractor oil service.");
            msg.steps.add("Connect to internet anytime for live cloud AI diagnostics.");
            msg.cost = "Standard tillage: ₹850 – ₹1,400/hr";
            msg.warning = "Verify crop stage & chemical safety with your local agricultural extension office.";
        }
        return msg;
    }
}
