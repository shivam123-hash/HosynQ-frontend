package com.hosynq

import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.provider.OpenableColumns
import com.facebook.react.bridge.ActivityEventListener
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.BaseActivityEventListener
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import java.io.File
import java.io.FileOutputStream

class HosynQDocumentPickerModule(reactContext: ReactApplicationContext) :
  ReactContextBaseJavaModule(reactContext) {

  private var pickerPromise: Promise? = null

  private val activityEventListener: ActivityEventListener = object : BaseActivityEventListener() {
    override fun onActivityResult(activity: Activity, requestCode: Int, resultCode: Int, data: Intent?) {
      if (requestCode != PICK_DOCUMENT_REQUEST_CODE) return
      val promise = pickerPromise ?: return
      pickerPromise = null

      if (resultCode != Activity.RESULT_OK || data?.data == null) {
        promise.resolve(null)
        return
      }

      val uri: Uri = data.data!!
      try {
        val resolver = reactApplicationContext.contentResolver
        var displayName = "document_${System.currentTimeMillis()}"
        var fileSize = 0L

        resolver.query(uri, null, null, null, null)?.use { cursor ->
          val nameIdx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
          val sizeIdx = cursor.getColumnIndex(OpenableColumns.SIZE)
          if (cursor.moveToFirst()) {
            if (nameIdx >= 0) {
              cursor.getString(nameIdx)?.let { displayName = it }
            }
            if (sizeIdx >= 0 && !cursor.isNull(sizeIdx)) {
              fileSize = cursor.getLong(sizeIdx)
            }
          }
        }

        val tempFile = File(reactApplicationContext.cacheDir, "${System.currentTimeMillis()}_$displayName")
        resolver.openInputStream(uri)?.use { input ->
          FileOutputStream(tempFile).use { output ->
            input.copyTo(output)
          }
        }
        if (fileSize == 0L && tempFile.exists()) {
          fileSize = tempFile.length()
        }

        val mime = resolver.getType(uri) ?: guessMimeFromName(displayName)
        val map = Arguments.createMap().apply {
          putString("uri", Uri.fromFile(tempFile).toString())
          putString("name", displayName)
          putString("type", mime)
          putDouble("size", fileSize.toDouble())
        }
        promise.resolve(map)
      } catch (e: Exception) {
        promise.reject("PICK_DOCUMENT_ERROR", e.message, e)
      }
    }
  }

  init {
    reactContext.addActivityEventListener(activityEventListener)
  }

  override fun getName(): String = "HosynQDocumentPicker"

  @ReactMethod
  fun pickDocument(promise: Promise) {
    val activity = reactApplicationContext.currentActivity
    if (activity == null) {
      promise.reject("NO_ACTIVITY", "Current activity is null")
      return
    }
    pickerPromise?.resolve(null)
    pickerPromise = promise

    val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
      addCategory(Intent.CATEGORY_OPENABLE)
      type = "*/*"
    }
    activity.startActivityForResult(intent, PICK_DOCUMENT_REQUEST_CODE)
  }

  private fun guessMimeFromName(name: String): String {
    val lower = name.lowercase()
    return when {
      lower.endsWith(".pdf") -> "application/pdf"
      lower.endsWith(".png") -> "image/png"
      lower.endsWith(".jpg") || lower.endsWith(".jpeg") -> "image/jpeg"
      lower.endsWith(".heic") -> "image/heic"
      lower.endsWith(".webp") -> "image/webp"
      lower.endsWith(".gif") -> "image/gif"
      lower.endsWith(".doc") -> "application/msword"
      lower.endsWith(".docx") -> "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
      lower.endsWith(".xls") -> "application/vnd.ms-excel"
      lower.endsWith(".xlsx") -> "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
      lower.endsWith(".ppt") -> "application/vnd.ms-powerpoint"
      lower.endsWith(".pptx") -> "application/vnd.openxmlformats-officedocument.presentationml.presentation"
      lower.endsWith(".txt") -> "text/plain"
      lower.endsWith(".csv") -> "text/csv"
      lower.endsWith(".rtf") -> "application/rtf"
      else -> "application/octet-stream"
    }
  }

  companion object {
    private const val PICK_DOCUMENT_REQUEST_CODE = 49123
  }
}
