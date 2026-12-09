package com.hosynq

import android.content.Intent
import android.content.pm.LabeledIntent
import android.content.pm.PackageManager
import android.net.Uri
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod

/**
 * Opens the user's email inbox (not a compose window).
 * - One email app installed  -> opens it directly.
 * - Several installed        -> shows the Android chooser (Gmail, Yahoo, Outlook, ...).
 * Resolves true when something was opened, false when no email app exists.
 */
class HosynQEmailAppModule(reactContext: ReactApplicationContext) :
  ReactContextBaseJavaModule(reactContext) {

  override fun getName(): String = "HosynQEmailApp"

  @ReactMethod
  fun openInbox(title: String?, promise: Promise) {
    val activity = reactApplicationContext.currentActivity
    if (activity == null) {
      promise.reject("NO_ACTIVITY", "No activity to open the email app from")
      return
    }

    try {
      val pm = activity.packageManager
      val launchIntents = findEmailPackages(pm).mapNotNull { pkg ->
        pm.getLaunchIntentForPackage(pkg)?.let { pkg to it }
      }

      if (launchIntents.isEmpty()) {
        promise.resolve(false)
        return
      }

      if (launchIntents.size == 1) {
        activity.startActivity(launchIntents[0].second)
        promise.resolve(true)
        return
      }

      val (_, first) = launchIntents[0]
      val chooser = Intent.createChooser(first, title ?: "Open email app")
      val extras = launchIntents.drop(1).map { (pkg, intent) ->
        val label = try {
          pm.getApplicationLabel(pm.getApplicationInfo(pkg, 0))
        } catch (e: PackageManager.NameNotFoundException) {
          pkg
        }
        LabeledIntent(intent, pkg, label, 0)
      }
      chooser.putExtra(Intent.EXTRA_INITIAL_INTENTS, extras.toTypedArray())
      activity.startActivity(chooser)
      promise.resolve(true)
    } catch (e: Exception) {
      promise.reject("OPEN_EMAIL_FAILED", e.message, e)
    }
  }

  /** Packages of installed email apps, own app excluded, in a stable order. */
  private fun findEmailPackages(pm: PackageManager): List<String> {
    val packages = LinkedHashSet<String>()

    val appEmail = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_APP_EMAIL)
    pm.queryIntentActivities(appEmail, 0).forEach { packages.add(it.activityInfo.packageName) }

    val sendTo = Intent(Intent.ACTION_SENDTO, Uri.parse("mailto:"))
    pm.queryIntentActivities(sendTo, 0).forEach { packages.add(it.activityInfo.packageName) }

    packages.remove(reactApplicationContext.packageName)
    return packages.toList()
  }
}
