const { withMainActivity } = require('expo/config-plugins');

module.exports = function withAndroidWebViewInsets(config) {
  return withMainActivity(config, (activity) => {
    const { contents, language } = activity.modResults;
    if (contents.includes('installSpotlogWebViewInsets()')) return activity;

    const createAnchor = '    super.onCreate(null)';
    const importsAnchor = 'import android.os.Bundle';
    if (language !== 'kt' || !contents.includes(createAnchor) || !contents.includes(importsAnchor)) {
      throw new Error('Spotlog WebView insets requires the Expo Kotlin activity template.');
    }

    activity.modResults.contents = contents.replace(importsAnchor, `${importsAnchor}
import android.view.View
import androidx.core.graphics.Insets
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat`).replace(createAnchor, `${createAnchor}
    installSpotlogWebViewInsets()
  }

  private fun installSpotlogWebViewInsets() {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) return
    val content = findViewById<View>(android.R.id.content)
    val handledTypes = WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout()
    ViewCompat.setOnApplyWindowInsetsListener(content) { _, insets ->
      // SafeAreaProvider reads the root window insets and the native shell already uses them.
      // Pass zeroed copies to WebView while preserving the keyboard (IME) inset and its updates.
      WindowInsetsCompat.Builder(insets).setInsets(handledTypes, Insets.NONE).build()
    }
    ViewCompat.requestApplyInsets(content)`);
    return activity;
  });
};
