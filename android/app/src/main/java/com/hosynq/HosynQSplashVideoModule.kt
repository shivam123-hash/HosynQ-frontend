package com.hosynq

import android.app.Activity
import android.graphics.Color
import android.media.AudioManager
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.view.Gravity
import android.view.ViewGroup
import android.widget.FrameLayout
import android.widget.VideoView
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import kotlin.math.ceil
import kotlin.math.max

/**
 * Plays res/raw/splash_video.mp4 full screen (cropped to fill, like "cover"), muted,
 * on top of the whole window.
 *
 * - play(): starts it; resolves when the video ends (or fails). The overlay STAYS,
 *   holding the last frame, so the app can finish building underneath it.
 * - hide(): fades the overlay out and removes it. JS calls this once the first
 *   screen is ready, so there is never an empty screen between video and app.
 */
class HosynQSplashVideoModule(reactContext: ReactApplicationContext) :
  ReactContextBaseJavaModule(reactContext) {

  private val mainHandler = Handler(Looper.getMainLooper())
  private var overlay: FrameLayout? = null
  private var videoView: VideoView? = null
  private var pendingPromise: Promise? = null

  override fun getName(): String = "HosynQSplashVideo"

  @ReactMethod
  fun play(promise: Promise) {
    mainHandler.post {
      val activity = reactApplicationContext.currentActivity
      if (activity == null || activity.isFinishing || overlay != null) {
        promise.resolve(false)
        return@post
      }
      val resId = activity.resources.getIdentifier("splash_video", "raw", activity.packageName)
      if (resId == 0) {
        promise.resolve(false)
        return@post
      }
      pendingPromise = promise
      try {
        showOverlay(activity, resId)
      } catch (e: Exception) {
        // No video, but keep the navy cover until JS hides it.
        resolvePlay(played = false)
      }
    }
  }

  /** Fade the overlay out and remove it. Safe to call more than once. */
  @ReactMethod
  fun hide() {
    mainHandler.post { removeOverlay(animated = true) }
  }

  /** Kept for older JS: same as hide(). */
  @ReactMethod
  fun stop() {
    hide()
  }

  private fun showOverlay(activity: Activity, resId: Int) {
    val decor = activity.window.decorView as ViewGroup
    val container = FrameLayout(activity).apply {
      setBackgroundColor(Color.parseColor("#0B1A2F"))
      clipChildren = true
      clipToPadding = true
      // Swallow touches so nothing underneath is tapped during the splash.
      isClickable = true
    }
    val video = VideoView(activity)
    // Don't pause music or podcasts the user is already playing.
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      video.setAudioFocusRequest(AudioManager.AUDIOFOCUS_NONE)
    }
    container.addView(
      video,
      FrameLayout.LayoutParams(
        ViewGroup.LayoutParams.MATCH_PARENT,
        ViewGroup.LayoutParams.MATCH_PARENT,
        Gravity.CENTER,
      ),
    )
    decor.addView(
      container,
      ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT),
    )
    overlay = container
    videoView = video

    video.setOnPreparedListener { mp ->
      mp.setVolume(0f, 0f)
      mp.isLooping = false
      // Scale the video up until it covers the screen, then centre it (crop the overflow).
      val cw = container.width.toFloat()
      val ch = container.height.toFloat()
      val vw = mp.videoWidth.toFloat()
      val vh = mp.videoHeight.toFloat()
      if (cw > 0 && ch > 0 && vw > 0 && vh > 0) {
        val scale = max(cw / vw, ch / vh)
        video.layoutParams = FrameLayout.LayoutParams(
          ceil(vw * scale).toInt(),
          ceil(vh * scale).toInt(),
          Gravity.CENTER,
        )
      }
      video.start()
    }
    // Ended: the VideoView keeps showing its last frame until hide().
    video.setOnCompletionListener { resolvePlay(played = true) }
    video.setOnErrorListener { _, _, _ ->
      resolvePlay(played = false)
      true
    }
    video.setVideoURI(Uri.parse("android.resource://${activity.packageName}/$resId"))
  }

  private fun resolvePlay(played: Boolean) {
    val promise = pendingPromise
    pendingPromise = null
    promise?.resolve(played)
  }

  private fun removeOverlay(animated: Boolean) {
    val container = overlay ?: run {
      resolvePlay(played = false)
      return
    }
    overlay = null
    val video = videoView
    videoView = null
    resolvePlay(played = false)
    val remove = {
      video?.stopPlayback()
      (container.parent as? ViewGroup)?.removeView(container)
    }
    if (animated) {
      container.animate().alpha(0f).setDuration(250).withEndAction { remove() }.start()
    } else {
      remove()
    }
  }

  override fun invalidate() {
    mainHandler.post { removeOverlay(animated = false) }
    super.invalidate()
  }
}
