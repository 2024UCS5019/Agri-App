package com.agriapp.fleet.ui;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.net.Uri;
import android.os.Bundle;
import android.provider.OpenableColumns;
import android.speech.RecognizerIntent;
import android.util.Base64;
import android.view.LayoutInflater;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.EditText;
import android.widget.ImageButton;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.core.content.FileProvider;
import androidx.fragment.app.Fragment;
import androidx.recyclerview.widget.LinearLayoutManager;
import androidx.recyclerview.widget.RecyclerView;

import com.agriapp.fleet.R;
import com.agriapp.fleet.data.AgriCloudSync;
import com.agriapp.fleet.data.AgriLocalDb;
import com.agriapp.fleet.model.Models;
import com.google.android.material.card.MaterialCardView;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.List;

public class AiChatFragment extends Fragment {

    private LinearLayout layoutEmpty, layoutAttachChip;
    private TextView tvAttachName;
    private RecyclerView rvChat;
    private EditText etInput;
    private Button btnSend;

    private final List<Models.ChatMessage> messages = new ArrayList<>();
    private ChatAdapter adapter;

    private Uri pendingPhotoUri;
    private String attachedName, attachedKind, attachedDataUrl, attachedText;

    private final ActivityResultLauncher<Uri> takePictureLauncher =
            registerForActivityResult(new ActivityResultContracts.TakePicture(), success -> {
                if (success && pendingPhotoUri != null) {
                    processUriAttachment(pendingPhotoUri, "crop_photo.jpg", true);
                }
            });

    private final ActivityResultLauncher<String> pickFileLauncher =
            registerForActivityResult(new ActivityResultContracts.GetContent(), uri -> {
                if (uri != null) {
                    String name = queryFileName(uri);
                    String mime = requireContext().getContentResolver().getType(uri);
                    boolean isImg = mime != null && mime.startsWith("image/");
                    processUriAttachment(uri, name, isImg);
                }
            });

    private final ActivityResultLauncher<Intent> voiceInputLauncher =
            registerForActivityResult(new ActivityResultContracts.StartActivityForResult(), res -> {
                if (res.getResultCode() == Activity.RESULT_OK && res.getData() != null) {
                    ArrayList<String> matches = res.getData().getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS);
                    if (matches != null && !matches.isEmpty()) {
                        String spoken = matches.get(0);
                        String existing = etInput.getText().toString().trim();
                        etInput.setText(existing.isEmpty() ? spoken : existing + " " + spoken);
                    }
                }
            });

    @Nullable
    @Override
    public View onCreateView(@NonNull LayoutInflater inflater, @Nullable ViewGroup container, @Nullable Bundle savedInstanceState) {
        return inflater.inflate(R.layout.fragment_ai_chat, container, false);
    }

    @Override
    public void onViewCreated(@NonNull View view, @Nullable Bundle savedInstanceState) {
        layoutEmpty = view.findViewById(R.id.layoutChatEmpty);
        layoutAttachChip = view.findViewById(R.id.layoutAttachChip);
        tvAttachName = view.findViewById(R.id.tvAttachChipName);
        rvChat = view.findViewById(R.id.rvChat);
        etInput = view.findViewById(R.id.etChatInput);
        btnSend = view.findViewById(R.id.btnSendChat);

        adapter = new ChatAdapter();
        rvChat.setLayoutManager(new LinearLayoutManager(requireContext()));
        rvChat.setAdapter(adapter);

        view.findViewById(R.id.btnNewChat).setOnClickListener(v -> {
            AgriLocalDb.getInstance(requireContext()).clearChats();
            messages.clear();
            syncChatVisibility();
        });
        view.findViewById(R.id.btnChatNotes).setOnClickListener(v -> showNotesDialog());
        view.findViewById(R.id.btnQuickDiesel).setOnClickListener(v -> sendQuestion("What is the best tractor gear and RPM to save diesel with a rotavator?"));
        view.findViewById(R.id.btnQuickRate).setOnClickListener(v -> sendQuestion("What fair ₹ billing rate should I charge per hour or per acre right now?"));
        view.findViewById(R.id.btnQuickLandPrep).setOnClickListener(v -> sendQuestion("How many passes and what ploughing depth work best for paddy and red soil?"));
        view.findViewById(R.id.btnQuickService).setOnClickListener(v -> sendQuestion("What engine oil, radiator, and safety checks should I inspect before field duty today?"));

        ImageButton btnFile = view.findViewById(R.id.btnAttachFile);
        ImageButton btnCamera = view.findViewById(R.id.btnTakePhoto);
        ImageButton btnVoice = view.findViewById(R.id.btnVoiceInput);
        btnFile.setOnClickListener(v -> pickFileLauncher.launch("*/*"));
        btnCamera.setOnClickListener(v -> launchCamera());
        btnVoice.setOnClickListener(v -> {
            try {
                Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
                intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
                intent.putExtra(RecognizerIntent.EXTRA_PROMPT, "Speak your tractor or crop question");
                voiceInputLauncher.launch(intent);
            } catch (Exception e) {
                Toast.makeText(requireContext(), "Voice input not available on this device", Toast.LENGTH_SHORT).show();
            }
        });
        view.findViewById(R.id.btnRemoveAttach).setOnClickListener(v -> clearAttachment());
        btnSend.setOnClickListener(v -> sendQuestion(etInput.getText().toString().trim()));

        messages.clear();
        messages.addAll(AgriLocalDb.getInstance(requireContext()).getChats());
        syncChatVisibility();
    }

    private void launchCamera() {
        try {
            File tmp = File.createTempFile("agri_cam_", ".jpg", requireContext().getCacheDir());
            pendingPhotoUri = FileProvider.getUriForFile(requireContext(), requireContext().getPackageName() + ".fileprovider", tmp);
            takePictureLauncher.launch(pendingPhotoUri);
        } catch (Exception e) {
            Toast.makeText(requireContext(), "Unable to open camera", Toast.LENGTH_SHORT).show();
        }
    }

    private String queryFileName(Uri uri) {
        try (Cursor c = requireContext().getContentResolver().query(uri, null, null, null, null)) {
            if (c != null && c.moveToFirst()) {
                int idx = c.getColumnIndex(OpenableColumns.DISPLAY_NAME);
                if (idx >= 0) return c.getString(idx);
            }
        } catch (Exception ignored) {}
        return "attachment";
    }

    private void processUriAttachment(Uri uri, String name, boolean isImage) {
        try (InputStream is = requireContext().getContentResolver().openInputStream(uri)) {
            if (is == null) return;
            attachedName = name;
            if (isImage) {
                Bitmap bmp = BitmapFactory.decodeStream(is);
                if (bmp != null) {
                    int maxW = 720;
                    if (bmp.getWidth() > maxW) {
                        int h = Math.round((bmp.getHeight() * (float) maxW) / bmp.getWidth());
                        bmp = Bitmap.createScaledBitmap(bmp, maxW, h, true);
                    }
                    ByteArrayOutputStream baos = new ByteArrayOutputStream();
                    bmp.compress(Bitmap.CompressFormat.JPEG, 80, baos);
                    attachedDataUrl = "data:image/jpeg;base64," + Base64.encodeToString(baos.toByteArray(), Base64.NO_WRAP);
                    attachedKind = "image";
                    attachedText = null;
                }
            } else {
                ByteArrayOutputStream baos = new ByteArrayOutputStream();
                byte[] buf = new byte[4096];
                int read;
                while ((read = is.read(buf)) != -1 && baos.size() < 24000) {
                    baos.write(buf, 0, read);
                }
                attachedKind = name.toLowerCase().endsWith(".pdf") ? "pdf" : "text";
                attachedText = new String(baos.toByteArray());
                attachedDataUrl = null;
            }
            tvAttachName.setText("📎 " + attachedName);
            layoutAttachChip.setVisibility(View.VISIBLE);
        } catch (Exception e) {
            Toast.makeText(requireContext(), "Could not read attachment", Toast.LENGTH_SHORT).show();
        }
    }

    private void clearAttachment() {
        attachedName = null;
        attachedKind = null;
        attachedDataUrl = null;
        attachedText = null;
        layoutAttachChip.setVisibility(View.GONE);
    }

    private void sendQuestion(String q) {
        if ((q == null || q.isEmpty()) && attachedName == null) return;
        String finalQ = (q != null && !q.isEmpty()) ? q : "Analyze attached file: " + attachedName;

        Models.ChatMessage userMsg = new Models.ChatMessage();
        userMsg.isUser = true;
        userMsg.question = attachedName != null ? finalQ + "\n[📎 " + attachedName + "]" : finalQ;
        userMsg.attachmentName = attachedName;
        userMsg.createdAtMs = System.currentTimeMillis();

        AgriLocalDb.getInstance(requireContext()).insertChat(userMsg);
        messages.add(userMsg);
        etInput.setText("");
        syncChatVisibility();

        String aName = attachedName;
        String aUrl = attachedDataUrl;
        String aKind = attachedKind;
        String aTxt = attachedText;
        clearAttachment();

        btnSend.setEnabled(false);
        AgriCloudSync.askAi(requireContext(), finalQ, aName, aUrl, aKind, aTxt, (reply, fromCloud) -> {
            if (!isAdded()) return;
            btnSend.setEnabled(true);
            messages.add(reply);
            syncChatVisibility();
        });
    }

    private void syncChatVisibility() {
        boolean empty = messages.isEmpty();
        layoutEmpty.setVisibility(empty ? View.VISIBLE : View.GONE);
        rvChat.setVisibility(empty ? View.GONE : View.VISIBLE);
        adapter.notifyDataSetChanged();
        if (!empty) {
            rvChat.scrollToPosition(messages.size() - 1);
        }
    }

    private void showNotesDialog() {
        List<Models.WorkNote> notes = AgriLocalDb.getInstance(requireContext()).getWorkNotes();
        if (notes.isEmpty()) {
            Toast.makeText(requireContext(), "No Work Notes saved yet", Toast.LENGTH_SHORT).show();
            return;
        }
        String[] items = new String[notes.size()];
        for (int i = 0; i < notes.size(); i++) {
            items[i] = "• " + notes.get(i).question + "\n" + notes.get(i).answer;
        }
        new AlertDialog.Builder(requireContext())
                .setTitle("Saved Work Notes")
                .setItems(items, null)
                .setPositiveButton("Close", null)
                .show();
    }

    private class ChatAdapter extends RecyclerView.Adapter<ChatAdapter.VH> {
        @NonNull
        @Override
        public VH onCreateViewHolder(@NonNull ViewGroup parent, int viewType) {
            return new VH(LayoutInflater.from(parent.getContext()).inflate(R.layout.item_chat, parent, false));
        }

        @Override
        public void onBindViewHolder(@NonNull VH h, int pos) {
            Models.ChatMessage m = messages.get(pos);
            if (m.isUser) {
                h.cardUser.setVisibility(View.VISIBLE);
                h.cardAi.setVisibility(View.GONE);
                h.tvUser.setText(m.question);
            } else {
                h.cardUser.setVisibility(View.GONE);
                h.cardAi.setVisibility(View.VISIBLE);
                h.tvAnswer.setText(m.answer);
                StringBuilder sb = new StringBuilder();
                for (int i = 0; i < m.steps.size(); i++) {
                    sb.append(i + 1).append(". ").append(m.steps.get(i)).append("\n");
                }
                h.tvSteps.setText(sb.toString().trim());
                h.tvSteps.setVisibility(m.steps.isEmpty() ? View.GONE : View.VISIBLE);
                h.tvCost.setText("₹ " + m.cost);
                h.tvCost.setVisibility(m.cost != null && !m.cost.isEmpty() ? View.VISIBLE : View.GONE);
                h.tvWarning.setText("⚠️ " + m.warning);
                h.tvWarning.setVisibility(m.warning != null && !m.warning.isEmpty() ? View.VISIBLE : View.GONE);
                h.btnNote.setOnClickListener(v -> {
                    Models.WorkNote note = new Models.WorkNote();
                    note.question = m.question;
                    note.answer = m.answer;
                    note.cost = m.cost;
                    note.createdAtMs = System.currentTimeMillis();
                    AgriLocalDb.getInstance(requireContext()).insertWorkNote(note);
                    Toast.makeText(requireContext(), "Saved to Work Notes", Toast.LENGTH_SHORT).show();
                });
            }
        }

        @Override
        public int getItemCount() {
            return messages.size();
        }

        class VH extends RecyclerView.ViewHolder {
            MaterialCardView cardUser, cardAi;
            TextView tvUser, tvAnswer, tvSteps, tvCost, tvWarning;
            Button btnNote;
            VH(@NonNull View v) {
                super(v);
                cardUser = v.findViewById(R.id.cardUserBubble);
                cardAi = v.findViewById(R.id.cardAiBubble);
                tvUser = v.findViewById(R.id.tvUserBubbleText);
                tvAnswer = v.findViewById(R.id.tvAiAnswer);
                tvSteps = v.findViewById(R.id.tvAiSteps);
                tvCost = v.findViewById(R.id.tvAiCost);
                tvWarning = v.findViewById(R.id.tvAiWarning);
                btnNote = v.findViewById(R.id.btnSaveNote);
            }
        }
    }
}
