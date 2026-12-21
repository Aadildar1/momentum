package app.momentum.tracker;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Lets the web app refresh the widget and collect ticks made on it. */
@CapacitorPlugin(name = "WidgetBridge")
public class WidgetBridgePlugin extends Plugin {

    @PluginMethod
    public void refresh(PluginCall call) {
        MomentumWidget.updateAll(getContext());
        call.resolve();
    }

    @PluginMethod
    public void takeOps(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("ops", WidgetStore.takeOps(getContext()));
        call.resolve(ret);
    }
}
