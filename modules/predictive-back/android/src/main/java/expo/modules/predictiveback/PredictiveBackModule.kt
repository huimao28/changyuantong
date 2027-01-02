package expo.modules.predictiveback

import android.app.Activity
import android.graphics.Outline
import android.os.Build
import android.view.View
import android.view.ViewGroup
import android.view.ViewOutlineProvider
import android.window.BackEvent
import android.window.OnBackAnimationCallback
import android.window.OnBackInvokedCallback
import android.window.OnBackInvokedDispatcher
import androidx.annotation.RequiresApi
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlin.math.max

/**
 * 谷歌式预测式返回：整页居中等比缩小（1 → 0.86）+ 圆角，露出下层页面，
 * 无横向平移。标准 react-native-screens Stack 不提供手势进度，
 * 这里直接接系统 OnBackAnimationCallback（API 34+）驱动顶层 Screen 视图；
 * API 33 只有 invoked 回调，提交时做同样的缩小淡出。
 * 是否启用由 JS 按导航状态控制（能返回且不在网页页时才注册，
 * 根页面不注册，系统 back-to-home 预览照常）。
 */
class PredictiveBackModule : Module() {
  private var registeredActivity: Activity? = null
  private var callback: OnBackInvokedCallback? = null
  private var topView: View? = null
  private var underlyingView: View? = null
  private var underlyingVisibility: Int = View.VISIBLE
  private var cornerRadiusPx: Float = 0f
  private var gestureActive = false

  override fun definition() = ModuleDefinition {
    Name("PredictiveBack")
    Events("onCommit")

    Function("setEnabled") { enabled: Boolean ->
      val activity = appContext.currentActivity
      activity?.runOnUiThread {
        if (enabled) register(activity) else unregister()
      }
    }

    OnDestroy { unregister() }
  }

  private fun register(activity: Activity) {
    if (Build.VERSION.SDK_INT < 33) return
    if (registeredActivity === activity && callback != null) return
    unregister()
    val cb: OnBackInvokedCallback =
      if (Build.VERSION.SDK_INT >= 34) AnimationCallback() else SimpleCallback()
    activity.onBackInvokedDispatcher.registerOnBackInvokedCallback(
      OnBackInvokedDispatcher.PRIORITY_DEFAULT,
      cb,
    )
    registeredActivity = activity
    callback = cb
  }

  private fun unregister() {
    val activity = registeredActivity
    val cb = callback
    if (activity != null && cb != null && Build.VERSION.SDK_INT >= 33) {
      runCatching { activity.onBackInvokedDispatcher.unregisterOnBackInvokedCallback(cb) }
    }
    registeredActivity = null
    callback = null
    if (gestureActive) restoreViews(animate = false)
    gestureActive = false
  }

  /** ScreenStack 的子视图即各层页面，最后一层为顶层、倒数第二层为下层。 */
  private fun findScreenViews(activity: Activity): Pair<View?, View?> {
    val root = activity.window?.decorView ?: return null to null
    val stack = findScreenStack(root) ?: return null to null
    val children = (0 until stack.childCount)
      .map { stack.getChildAt(it) }
      .filter { it.width > 0 && it.height > 0 }
    if (children.isEmpty()) return null to null
    return children.last() to children.getOrNull(children.size - 2)
  }

  private fun findScreenStack(view: View): ViewGroup? {
    if (view is ViewGroup) {
      if (view.javaClass.name.contains("ScreenStack")) return view
      for (i in 0 until view.childCount) {
        findScreenStack(view.getChildAt(i))?.let { return it }
      }
    }
    return null
  }

  private fun beginGesture() {
    val activity = registeredActivity ?: appContext.currentActivity ?: return
    val (top, underlying) = findScreenViews(activity)
    topView = top
    underlyingView = underlying
    gestureActive = top != null
    if (top == null) return
    underlying?.let {
      underlyingVisibility = it.visibility
      it.visibility = View.VISIBLE
    }
    top.animate().cancel()
    top.pivotX = top.width / 2f
    top.pivotY = top.height / 2f
    cornerRadiusPx = 0f
    top.outlineProvider = object : ViewOutlineProvider() {
      override fun getOutline(view: View, outline: Outline) {
        outline.setRoundRect(0, 0, view.width, view.height, cornerRadiusPx)
      }
    }
    top.clipToOutline = true
  }

  private fun applyProgress(progress: Float) {
    val top = topView ?: return
    val p = progress.coerceIn(0f, 1f)
    val scale = 1f - 0.14f * p
    top.scaleX = scale
    top.scaleY = scale
    val density = top.resources.displayMetrics.density
    cornerRadiusPx = 28f * density * p
    top.invalidateOutline()
  }

  private fun restoreViews(animate: Boolean) {
    val top = topView
    val underlying = underlyingView
    topView = null
    underlyingView = null
    if (top == null) return
    val finish = {
      top.scaleX = 1f
      top.scaleY = 1f
      top.alpha = 1f
      top.clipToOutline = false
      top.outlineProvider = null
      underlying?.visibility = underlyingVisibility
    }
    if (animate) {
      top.animate().scaleX(1f).scaleY(1f).alpha(1f).setDuration(200)
        .withEndAction { finish() }.start()
      // 圆角随回弹收回
      top.animate().setUpdateListener {
        cornerRadiusPx = max(0f, cornerRadiusPx * 0.8f)
        top.invalidateOutline()
      }
    } else {
      top.animate().cancel()
      finish()
    }
  }

  private fun commit() {
    val top = topView
    gestureActive = false
    if (top == null) {
      sendEvent("onCommit")
      return
    }
    // 提交：最后一段淡出到 0.86，再让 JS 真正 pop，避免与 slide 动画叠加闪烁
    applyProgress(max(0.85f, (1f - top.scaleX) / 0.14f))
    top.animate().scaleX(0.86f).scaleY(0.86f).alpha(0f).setDuration(180)
      .withEndAction {
        sendEvent("onCommit")
        // pop 动画结束后复位（视图通常已被移除，复位无副作用）
        top.postDelayed({
          top.scaleX = 1f
          top.scaleY = 1f
          top.alpha = 1f
          top.clipToOutline = false
          top.outlineProvider = null
        }, 450)
        topView = null
        underlyingView = null
      }.start()
  }

  @RequiresApi(34)
  private inner class AnimationCallback : OnBackAnimationCallback {
    override fun onBackStarted(backEvent: BackEvent) = beginGesture()
    override fun onBackProgressed(backEvent: BackEvent) = applyProgress(backEvent.progress)
    override fun onBackCancelled() {
      gestureActive = false
      restoreViews(animate = true)
    }
    override fun onBackInvoked() = commit()
  }

  @RequiresApi(33)
  private inner class SimpleCallback : OnBackInvokedCallback {
    override fun onBackInvoked() {
      beginGesture()
      commit()
    }
  }
}
