package com.agriapp.fleet.ui.view;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.RectF;
import android.util.AttributeSet;
import android.view.View;

import androidx.annotation.Nullable;
import androidx.core.content.ContextCompat;

import com.agriapp.fleet.R;

import java.util.ArrayList;
import java.util.List;

/**
 * Pure native Android Canvas bar chart rendering Monthly Revenue & Field Hours.
 */
public class MonthlyBarChartView extends View {

    public static class MonthEntry {
        public final String label;
        public final int revenue;
        public final float hours;

        public MonthEntry(String label, int revenue, float hours) {
            this.label = label;
            this.revenue = revenue;
            this.hours = hours;
        }
    }

    private final List<MonthEntry> entries = new ArrayList<>();
    private final Paint gridPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint revPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint hrPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint textPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint valuePaint = new Paint(Paint.ANTI_ALIAS_FLAG);

    public MonthlyBarChartView(Context context) {
        super(context);
        init(context);
    }

    public MonthlyBarChartView(Context context, @Nullable AttributeSet attrs) {
        super(context, attrs);
        init(context);
    }

    private void init(Context ctx) {
        gridPaint.setColor(ContextCompat.getColor(ctx, R.color.card_border));
        gridPaint.setStrokeWidth(2f);

        revPaint.setColor(ContextCompat.getColor(ctx, R.color.brand_green));
        revPaint.setStyle(Paint.Style.FILL);

        hrPaint.setColor(0xFF06B6D4);
        hrPaint.setStyle(Paint.Style.FILL);

        textPaint.setColor(ContextCompat.getColor(ctx, R.color.text_secondary));
        textPaint.setTextSize(28f);
        textPaint.setTextAlign(Paint.Align.CENTER);

        valuePaint.setColor(ContextCompat.getColor(ctx, R.color.text_primary));
        valuePaint.setTextSize(24f);
        valuePaint.setTextAlign(Paint.Align.CENTER);
    }

    public void setEntries(List<MonthEntry> data) {
        entries.clear();
        if (data != null) entries.addAll(data);
        invalidate();
    }

    @Override
    protected void onDraw(Canvas canvas) {
        super.onDraw(canvas);
        int w = getWidth();
        int h = getHeight();
        if (w <= 0 || h <= 0) return;

        float topPad = 40f;
        float bottomPad = 56f;
        float leftPad = 24f;
        float rightPad = 24f;
        float chartH = h - topPad - bottomPad;
        float chartW = w - leftPad - rightPad;

        for (int i = 0; i <= 3; i++) {
            float y = topPad + (chartH * i / 3f);
            canvas.drawLine(leftPad, y, w - rightPad, y, gridPaint);
        }

        if (entries.isEmpty()) {
            canvas.drawText("No monthly billing records yet", w / 2f, topPad + chartH / 2f, textPaint);
            return;
        }

        int maxRev = 1;
        float maxHrs = 1f;
        for (MonthEntry e : entries) {
            if (e.revenue > maxRev) maxRev = e.revenue;
            if (e.hours > maxHrs) maxHrs = e.hours;
        }

        int count = entries.size();
        float slotW = chartW / count;
        float barW = Math.min(34f, slotW * 0.28f);

        for (int i = 0; i < count; i++) {
            MonthEntry e = entries.get(i);
            float cx = leftPad + slotW * i + slotW / 2f;

            float revRatio = e.revenue / (float) maxRev;
            float hrRatio = e.hours / maxHrs;

            float revH = Math.max(e.revenue > 0 ? 12f : 4f, chartH * revRatio);
            float hrH = Math.max(e.hours > 0 ? 12f : 4f, chartH * hrRatio);

            float baseLine = topPad + chartH;
            RectF revRect = new RectF(cx - barW - 4f, baseLine - revH, cx - 4f, baseLine);
            RectF hrRect = new RectF(cx + 4f, baseLine - hrH, cx + barW + 4f, baseLine);

            canvas.drawRoundRect(revRect, 8f, 8f, revPaint);
            canvas.drawRoundRect(hrRect, 8f, 8f, hrPaint);

            canvas.drawText(e.label, cx, h - 16f, textPaint);
            if (e.revenue > 0) {
                canvas.drawText("₹" + e.revenue, cx, baseLine - Math.max(revH, hrH) - 10f, valuePaint);
            }
        }
    }
}
