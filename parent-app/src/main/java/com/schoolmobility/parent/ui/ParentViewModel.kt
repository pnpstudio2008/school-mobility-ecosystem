package com.schoolmobility.parent.ui

import android.app.Application
import android.app.NotificationChannel
import android.app.NotificationManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.schoolmobility.core.model.*
import com.schoolmobility.core.network.NetworkClient
import com.schoolmobility.core.network.SessionManager
import io.socket.client.Socket
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import org.json.JSONObject

data class ParentUiState(
    val isLoggedIn: Boolean = false,
    val baseUrl: String = SessionManager.DEFAULT_BASE_URL,
    val supabaseUrl: String = "",
    val supabaseAnonKey: String = "",
    val isSupabaseMode: Boolean = false,
    val guardian: GuardianProfile? = null,
    val children: List<ParentChildItem> = emptyList(),
    val selectedChildId: String? = null,
    val tracking: TrackingStatusResponse? = null,
    val history: List<JourneyHistoryItem> = emptyList(),
    val notifications: List<NotificationItem> = emptyList(),
    val wsConnected: Boolean = false,
    val loading: Boolean = false,
    val error: String? = null,
)

class ParentViewModel(application: Application) : AndroidViewModel(application) {
    private val session = SessionManager(application)
    private var api = NetworkClient.createApi(session)
    private var socket: Socket? = null
    private var pollingJob: Job? = null
    private val seenNotificationIds = mutableSetOf<String>()
    private var notificationsInitialized = false

    private val _state = MutableStateFlow(
        ParentUiState(
            isLoggedIn = session.token != null && session.getUser()?.role == "PARENT",
            baseUrl = session.baseUrl,
            supabaseUrl = session.supabaseUrl,
            supabaseAnonKey = session.supabaseAnonKey,
            isSupabaseMode = session.isSupabaseMode,
        ),
    )
    val state: StateFlow<ParentUiState> = _state.asStateFlow()

    init {
        ensureNotificationChannel()
        if (_state.value.isLoggedIn) {
            startRealtime()
            refreshAll()
        }
    }

    fun updateBaseUrl(url: String) {
        session.baseUrl = url
        session.forceLocalBackend = true
        api = NetworkClient.createApi(session)
        _state.update {
            it.copy(baseUrl = session.baseUrl, isSupabaseMode = session.isSupabaseMode)
        }
    }

    fun configureSupabase(url: String, anonKey: String) {
        session.supabaseUrl = url
        session.supabaseAnonKey = anonKey
        session.forceLocalBackend = false
        api = NetworkClient.createApi(session)
        _state.update {
            it.copy(
                supabaseUrl = session.supabaseUrl,
                supabaseAnonKey = session.supabaseAnonKey,
                isSupabaseMode = session.isSupabaseMode,
            )
        }
    }

    fun login(identifier: String, password: String) {
        viewModelScope.launch {
            _state.update { it.copy(loading = true, error = null) }
            try {
                val (resolvedApi, res) = NetworkClient.loginWithAutoEndpoint(
                    session,
                    LoginRequest(identifier.trim(), password),
                )
                api = resolvedApi
                if (!res.isSuccessful || res.body() == null) {
                    _state.update {
                        it.copy(
                            loading = false,
                            baseUrl = session.baseUrl,
                            isSupabaseMode = session.isSupabaseMode,
                            error = NetworkClient.extractErrorMessage(res),
                        )
                    }
                    return@launch
                }
                val body = res.body()!!
                if (body.user.role != "PARENT") {
                    _state.update {
                        it.copy(loading = false, error = "Account role is ${body.user.role}. Guardian credentials required.")
                    }
                    return@launch
                }
                session.saveSession(body.accessToken, body.user)
                seenNotificationIds.clear()
                notificationsInitialized = false
                _state.update {
                    it.copy(
                        isLoggedIn = true,
                        baseUrl = session.baseUrl,
                        isSupabaseMode = session.isSupabaseMode,
                        loading = false,
                    )
                }
                startRealtime()
                refreshAll()
            } catch (e: Exception) {
                _state.update { it.copy(loading = false, error = "Connection failed: ${e.message}") }
            }
        }
    }

    fun logout() {
        stopRealtime()
        session.clear()
        seenNotificationIds.clear()
        notificationsInitialized = false
        _state.value = ParentUiState(
            baseUrl = session.baseUrl,
            supabaseUrl = session.supabaseUrl,
            supabaseAnonKey = session.supabaseAnonKey,
            isSupabaseMode = session.isSupabaseMode,
        )
    }

    fun refreshAll(silent: Boolean = false) {
        viewModelScope.launch {
            if (!silent) {
                _state.update { it.copy(loading = true, error = null) }
            }
            try {
                val childrenRes = api.getParentChildren()
                val historyRes = api.getParentHistory()
                val notifRes = api.getNotifications()

                val newNotifs = notifRes.body()
                if (newNotifs != null) {
                    if (notificationsInitialized) {
                        newNotifs
                            .filter { it.readAt == null && !seenNotificationIds.contains(it.id) }
                            .forEach { postLocalNotification(it.title, it.message) }
                    } else {
                        notificationsInitialized = true
                    }
                    seenNotificationIds.addAll(newNotifs.map { it.id })
                }

                if (childrenRes.isSuccessful && childrenRes.body() != null) {
                    val data = childrenRes.body()!!
                    val selectedId = _state.value.selectedChildId
                        ?.takeIf { id -> data.children.any { it.id == id } }
                        ?: data.children.firstOrNull()?.id

                    _state.update {
                        it.copy(
                            guardian = data.guardian,
                            children = data.children,
                            selectedChildId = selectedId,
                            history = historyRes.body() ?: it.history,
                            notifications = newNotifs ?: it.notifications,
                            wsConnected = if (session.isSupabaseMode) true else it.wsConnected,
                            loading = false,
                        )
                    }

                    val selectedChild = data.children.find { it.id == selectedId }
                    val tripId = selectedChild?.activeTrackingTripId
                        ?: listOfNotNull(selectedChild?.afternoonTrip, selectedChild?.morningTrip)
                            .firstOrNull { it.tripStatus == "IN_PROGRESS" }?.tripId
                        ?: selectedChild?.afternoonTrip?.tripId
                        ?: selectedChild?.morningTrip?.tripId
                    if (tripId != null && selectedChild != null) {
                        loadTracking(tripId, selectedChild.id)
                    } else {
                        _state.update { it.copy(tracking = null) }
                    }
                } else if (!silent) {
                    _state.update { it.copy(loading = false, error = NetworkClient.extractErrorMessage(childrenRes)) }
                }
            } catch (e: Exception) {
                if (!silent) {
                    _state.update { it.copy(loading = false, error = e.message ?: "Refresh failed") }
                }
            }
        }
    }

    fun selectChild(child: ParentChildItem) {
        _state.update { it.copy(selectedChildId = child.id) }
        val tripId = child.activeTrackingTripId
            ?: listOfNotNull(child.afternoonTrip, child.morningTrip)
                .firstOrNull { it.tripStatus == "IN_PROGRESS" }?.tripId
            ?: child.afternoonTrip?.tripId
            ?: child.morningTrip?.tripId
        if (tripId != null) {
            loadTracking(tripId, child.id)
        } else {
            _state.update { it.copy(tracking = null) }
        }
    }

    fun loadTracking(tripId: String, studentId: String? = null) {
        viewModelScope.launch {
            try {
                val res = api.getTripTracking(tripId, studentId)
                if (res.isSuccessful && res.body() != null) {
                    _state.update { it.copy(tracking = res.body()) }
                }
            } catch (_: Exception) {
            }
        }
    }

    fun markNotificationRead(id: String) {
        viewModelScope.launch {
            try {
                api.markNotificationRead(id)
            } catch (_: Exception) {
            }
            refreshAll(silent = true)
        }
    }

    private fun startRealtime() {
        stopRealtime()
        if (session.isSupabaseMode) {
            // Direct Supabase HTTPS mode: live polling for active trips & notifications
            pollingJob = viewModelScope.launch {
                var tick = 0
                while (isActive && _state.value.isLoggedIn) {
                    delay(4000L)
                    tick++
                    val tracking = _state.value.tracking
                    val selectedChildId = _state.value.selectedChildId
                    if (tracking != null && tracking.trackingActive) {
                        loadTracking(tracking.tripId, selectedChildId)
                    }
                    if (tick % 2 == 0) {
                        refreshAll(silent = true)
                    }
                }
            }
            return
        }
        connectSocket()
    }

    private fun stopRealtime() {
        pollingJob?.cancel()
        pollingJob = null
        socket?.disconnect()
        socket = null
    }

    private fun connectSocket() {
        val s = NetworkClient.createSocket(session) ?: return
        s.on(Socket.EVENT_CONNECT) {
            _state.update { it.copy(wsConnected = true) }
        }
        s.on(Socket.EVENT_DISCONNECT) {
            _state.update { it.copy(wsConnected = false) }
        }
        s.on("tracking:location") { args ->
            val obj = args.firstOrNull() as? JSONObject ?: return@on
            val tripId = obj.optString("tripId")
            val current = _state.value.tracking
            if (current != null && current.tripId == tripId && current.trackingActive) {
                _state.update {
                    it.copy(
                        tracking = current.copy(
                            vehicleLocation = TrackingVehicleLocation(
                                latitude = obj.optDouble("latitude"),
                                longitude = obj.optDouble("longitude"),
                                speedKmh = obj.optDouble("speedKmh"),
                                heading = obj.optDouble("heading"),
                                accuracyM = obj.optDouble("accuracyM"),
                                routeDeviation = obj.optBoolean("routeDeviation"),
                            ),
                            etaMinutes = obj.optInt("etaToDestinationMin", current.etaMinutes ?: 5),
                            lastLocationAt = obj.optString("lastLocationAt"),
                        ),
                    )
                }
            }
        }
        s.on("tracking:status") {
            refreshAll(silent = true)
        }
        s.on("trip:event") {
            refreshAll(silent = true)
        }
        s.on("notification:new") { args ->
            val obj = args.firstOrNull() as? JSONObject
            if (obj != null) {
                postLocalNotification(
                    obj.optString("title", "School Mobility Update"),
                    obj.optString("message", ""),
                )
            }
            refreshAll(silent = true)
        }
        s.connect()
        socket = s
    }

    private fun ensureNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val nm = getApplication<Application>().getSystemService(NotificationManager::class.java)
            val channel = NotificationChannel(
                "parent_journey_alerts",
                "Student Journey Alerts",
                NotificationManager.IMPORTANCE_HIGH,
            )
            nm.createNotificationChannel(channel)
        }
    }

    private fun postLocalNotification(title: String, message: String) {
        val ctx = getApplication<Application>()
        val nm = ctx.getSystemService(NotificationManager::class.java)
        val notif = NotificationCompat.Builder(ctx, "parent_journey_alerts")
            .setSmallIcon(android.R.drawable.ic_dialog_info)
            .setContentTitle(title)
            .setContentText(message)
            .setStyle(NotificationCompat.BigTextStyle().bigText(message))
            .setAutoCancel(true)
            .build()
        nm.notify((System.currentTimeMillis() % 100000).toInt(), notif)
    }

    override fun onCleared() {
        super.onCleared()
        stopRealtime()
    }
}
