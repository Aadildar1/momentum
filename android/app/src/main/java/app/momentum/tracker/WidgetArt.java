package app.momentum.tracker;

import android.content.Context;
import android.content.res.Configuration;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;
import android.graphics.Typeface;

/** Draws the progress ring and tick circles shown on the widget. */
final class WidgetArt {
    private WidgetArt() {}

    static boolean isNight(Context ctx) {
        return (ctx.getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
    }

    private static float dp(Context ctx, float v) {
        return v * ctx.getResources().getDisplayMetrics().density;
    }

    static Bitmap ring(Context ctx, float value, boolean hasItems) {
        boolean night = isNight(ctx);
        int size = Math.round(dp(ctx, 40));
        Bitmap b = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(b);
        float stroke = dp(ctx, 4.5f);
        RectF r = new RectF(stroke / 2 + 1, stroke / 2 + 1, size - stroke / 2 - 1, size - stroke / 2 - 1);
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        p.setStyle(Paint.Style.STROKE);
        p.setStrokeWidth(stroke);
        p.setColor(night ? 0xFF33322F : 0xFFE4E1DA);
        c.drawOval(r, p);
        if (value > 0) {
            p.setStrokeCap(Paint.Cap.ROUND);
            p.setColor(value >= 1f ? (night ? 0xFF5BB974 : 0xFF1E8E3E) : (night ? 0xFFF1EFEA : 0xFF111111));
            c.drawArc(r, -90, 360 * Math.min(1f, value), false, p);
        }
        Paint t = new Paint(Paint.ANTI_ALIAS_FLAG);
        t.setColor(night ? 0xFFF1EFEA : 0xFF111111);
        t.setTextSize(dp(ctx, 11));
        t.setTypeface(Typeface.create("sans-serif-medium", Typeface.NORMAL));
        t.setTextAlign(Paint.Align.CENTER);
        String label = hasItems ? Math.round(value * 100) + "%" : "–";
        Paint.FontMetrics fm = t.getFontMetrics();
        c.drawText(label, size / 2f, size / 2f - (fm.ascent + fm.descent) / 2, t);
        return b;
    }

    static Bitmap check(Context ctx, boolean done, int color) {
        boolean night = isNight(ctx);
        int size = Math.round(dp(ctx, 24));
        Bitmap b = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(b);
        float stroke = dp(ctx, 2);
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        float cx = size / 2f;
        float rad = size / 2f - stroke;
        if (done) {
            p.setStyle(Paint.Style.FILL);
            p.setColor(color);
            c.drawCircle(cx, cx, rad + stroke / 2, p);
            Paint k = new Paint(Paint.ANTI_ALIAS_FLAG);
            k.setStyle(Paint.Style.STROKE);
            k.setStrokeWidth(dp(ctx, 2.4f));
            k.setStrokeCap(Paint.Cap.ROUND);
            k.setStrokeJoin(Paint.Join.ROUND);
            k.setColor(Color.luminance(color) > 0.6f ? 0xFF111111 : 0xFFFFFFFF);
            Path path = new Path();
            path.moveTo(size * 0.29f, size * 0.52f);
            path.lineTo(size * 0.44f, size * 0.67f);
            path.lineTo(size * 0.72f, size * 0.37f);
            c.drawPath(path, k);
        } else {
            p.setStyle(Paint.Style.STROKE);
            p.setStrokeWidth(stroke);
            p.setColor(night ? 0xFF6B6862 : 0xFFC9C5BC);
            c.drawCircle(cx, cx, rad, p);
        }
        return b;
    }
}
