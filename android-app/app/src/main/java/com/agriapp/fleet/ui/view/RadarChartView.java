package com.agriapp.fleet.ui.view;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Path;
import android.util.AttributeSet;
import android.view.View;

import androidx.annotation.Nullable;
import androidx.core.content.ContextCompat;

import com.agriapp.fleet.R;

/**
 * Custom Canvas Hexagonal Radar View for Owner AI Hub telemetry.
 */
public class RadarChartView extends View {

    private final String[] labels = {
            "Fuel Eco", "Tilling Speed", "Precision Depth",
            "Machine Care", "Farmer CSAT", "Acreage Output"
    };
    private float[] values = {0f, 0f, 0f, 0f, 0f, 0f};

    private final Paint webPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint fillPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint strokePaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint labelPaint = new Paint(Paint.ANTI_ALIAS_FLAG);

    public RadarChartView(Context context) {
        super(context);
        init(context);
    }

    public RadarChartView(Context context, @Nullable AttributeSet attrs) {
        super(context, attrs);
        init(context);
    }

    private void init(Context ctx) {
        webPaint.setStyle(Paint.Style.STROKE);
        webPaint.setColor(ContextCompat.getColor(ctx, R.color.card_border));
        webPaint.setStrokeWidth(2f);

        fillPaint.setStyle(Paint.Style.FILL);
        fillPaint.setColor(0x441FA85A);

        strokePaint.setStyle(Paint.Style.STROKE);
        strokePaint.setColor(ContextCompat.getColor(ctx, R.color.brand_green));
        strokePaint.setStrokeWidth(5f);

        labelPaint.setColor(ContextCompat.getColor(ctx, R.color.text_secondary));
        labelPaint.setTextSize(26f);
        labelPaint.setTextAlign(Paint.Align.CENTER);
    }

    public void setValues(float[] sixNormalizedValues0To100) {
        if (sixNormalizedValues0To100 != null && sixNormalizedValues0To100.length == 6) {
            this.values = sixNormalizedValues0To100;
            invalidate();
        }
    }

    @Override
    protected void onDraw(Canvas canvas) {
        super.onDraw(canvas);
        int w = getWidth();
        int h = getHeight();
        if (w <= 0 || h <= 0) return;

        float cx = w / 2f;
        float cy = h / 2f;
        float radius = Math.min(w, h) * 0.34f;
        int sides = 6;

        // Draw 4 concentric hexagons
        for (int ring = 1; ring <= 4; ring++) {
            float r = radius * ring / 4f;
            Path p = new Path();
            for (int i = 0; i < sides; i++) {
                double angle = Math.toRadians(-90 + i * 60);
                float x = cx + (float) (r * Math.cos(angle));
                float y = cy + (float) (r * Math.sin(angle));
                if (i == 0) p.moveTo(x, y);
                else p.lineTo(x, y);
            }
            p.close();
            canvas.drawPath(p, webPaint);
        }

        // Draw radial axes and labels
        for (int i = 0; i < sides; i++) {
            double angle = Math.toRadians(-90 + i * 60);
            float ax = cx + (float) (radius * Math.cos(angle));
            float ay = cy + (float) (radius * Math.sin(angle));
            canvas.drawLine(cx, cy, ax, ay, webPaint);

            float lx = cx + (float) ((radius + 38f) * Math.cos(angle));
            float ly = cy + (float) ((radius + 26f) * Math.sin(angle)) + 8f;
            canvas.drawText(labels[i], lx, ly, labelPaint);
        }

        // Draw data polygon
        Path dataPath = new Path();
        for (int i = 0; i < sides; i++) {
            float pct = Math.max(6f, Math.min(100f, values[i])) / 100f;
            double angle = Math.toRadians(-90 + i * 60);
            float dx = cx + (float) (radius * pct * Math.cos(angle));
            float dy = cy + (float) (radius * pct * Math.sin(angle));
            if (i == 0) dataPath.moveTo(dx, dy);
            else dataPath.lineTo(dx, dy);
        }
        dataPath.close();
        canvas.drawPath(dataPath, fillPaint);
        canvas.drawPath(dataPath, strokePaint);
    }
}
