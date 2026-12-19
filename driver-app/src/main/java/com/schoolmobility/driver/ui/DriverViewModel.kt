package com.schoolmobility.driver.ui

import android.annotation.SuppressLint
import android.app.Application
import android.content.Intent
import android.os.Build
import android.os.Looper
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.google.android.gms.location.LocationCallback
import com.google.android.gms.location.LocationRequest
import com.google.android.gms.location.LocationResult
import com.google.android.gms.location.LocationServices
import com.google.android.gms.location.Priority
import com.schoolmobility.core.geo.GeofenceEngine
import com.schoolmobility.core.model.*
import com.schoolmobility.core.network.NetworkClient
import com.schoolmobility.core.network.OfflineEventQueue
import com.schoolmobility.core.network.SessionManager
import com.schoolmobility.driver.service.DriverLocationService
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import org.json.JSONObject
import java.time.Instant

data class DriverUiState(
    val isLoggedIn: Boolean = false,
    val baseUrl: String = SessionManager.DEFAULT_BASE_URL,
    val supabaseUrl: String = "",
    val supabaseAnonKey: String = "",
    val isSupabaseMode: Boolean = false,
    val user: UserProfile? = null,
    val dashboard: DriverDashboardResponse? = null,
    val activeTripData: TripHydrationResponse? = null,
    val currentLat: Double? = null,
    val currentLng: Double? = null,
    val speedKmh: Double = 0.0,
    val accuracyM: Double = 10.0,
    val lowAccuracyWarning: Boolean = false,
    val routeDeviation: Boolean = false,
    val nextStop: NextStopEta? = null,
    val etaToDestinationMin: Int? = null,
    val activePopupStudent: TripStudent? = null,
    val activePopupSource: String = "MANUAL",
    val unresolvedWarning: List<TripStudent>? = null,
    val offlineQueueCount: Int = 0,
    val isSimulating: Boolean = false,
    val loading: Boolean = false,
    val statusBanner: String? = null,
    val error: String? = null,
)

class DriverViewModel(application: Application) : AndroidViewModel(application) {
    private val session = SessionManager(application)
    private val offlineQueue = OfflineEventQueue(application)
    private var api = NetworkClient.createApi(session)
    private val fusedClient = LocationServices.getFusedLocationProviderClient(application)

    private val _state = MutableStateFlow(
        DriverUiState(
            isLoggedIn = session.token != null && session.getUser()?.role == "DRIVER",
            baseUrl = session.baseUrl,
            supabaseUrl = session.supabaseUrl,
            supabaseAnonKey = session.supabaseAnonKey,
            isSupabaseMode = session.isSupabaseMode,
            user = session.getUser(),
            offlineQueueCount = offlineQueue.count(),
        ),
    )
    val state: StateFlow<DriverUiState> = _state.asStateFlow()

    private val dismissedGeofenceKeys = mutableSetOf<String>()
    private var locationCallback: LocationCallback? = null
    private var simulatorJob: Job? = null

    init {
        if (_state.value.isLoggedIn) {
            refreshDashboard()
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
                if (body.user.role != "DRIVER") {
                    _state.update {
                        it.copy(loading = false, error = "Account role is ${body.user.role}. Driver credentials required.")
                    }
                    return@launch
                }
                session.saveSession(body.accessToken, body.user)
                _state.update {
                    it.copy(
                        isLoggedIn = true,
                        baseUrl = session.baseUrl,
                        isSupabaseMode = session.isSupabaseMode,
                        user = body.user,
                        loading = false,
                    )
                }
                refreshDashboard()
            } catch (e: Exception) {
                _state.update { it.copy(loading = false, error = "Connection failed: ${e.message}") }
            }
        }
    }

    fun logout() {
        stopTrackingAndService()
        session.clear()
        dismissedGeofenceKeys.clear()
        _state.value = DriverUiState(
            baseUrl = session.baseUrl,
            supabaseUrl = session.supabaseUrl,
            supabaseAnonKey = session.supabaseAnonKey,
            isSupabaseMode = session.isSupabaseMode,
        )
    }

    fun refreshDashboard() {
        viewModelScope.launch {
            _state.update { it.copy(loading = true, error = null) }
            try {
                val res = api.getDriverDashboard()
                if (!res.isSuccessful || res.body() == null) {
                    _state.update { it.copy(loading = false, error = NetworkClient.extractErrorMessage(res)) }
                    return@launch
                }
                val dash = res.body()!!
                _state.update { it.copy(dashboard = dash, loading = false) }

                val activeBrief = dash.activeTrip
                if (activeBrief != null && activeBrief.status == "IN_PROGRESS") {
                    loadTrip(activeBrief.id)
                }
            } catch (e: Exception) {
                _state.update { it.copy(loading = false, error = e.message ?: "Failed to load dashboard") }
            }
        }
    }

    fun startOrResumeRoute(route: RouteSummary) {
        viewModelScope.launch {
            _state.update { it.copy(loading = true, error = null) }
            try {
                val lat = _state.value.currentLat ?: route.startLat
                val lng = _state.value.currentLng ?: route.startLng
                val res = api.startTrip(StartTripRequest(route.id, lat, lng, _state.value.accuracyM))
                if (!res.isSuccessful || res.body() == null) {
                    _state.update { it.copy(loading = false, error = NetworkClient.extractErrorMessage(res)) }
                    return@launch
                }
                val hydration = res.body()!!
                onTripActive(hydration)
            } catch (e: Exception) {
                _state.update { it.copy(loading = false, error = "Unable to start route: ${e.message}") }
            }
        }
    }

    private fun loadTrip(tripId: String) {
        viewModelScope.launch {
            try {
                val res = api.getTrip(tripId)
                if (res.isSuccessful && res.body() != null) {
                    onTripActive(res.body()!!)
                }
            } catch (_: Exception) {
            }
        }
    }

    private fun onTripActive(hydration: TripHydrationResponse) {
        _state.update {
            it.copy(
                activeTripData = hydration,
                currentLat = hydration.trip.currentLat ?: hydration.trip.startLat,
                currentLng = hydration.trip.currentLng ?: hydration.trip.startLng,
                loading = false,
                statusBanner = "Active: ${hydration.trip.routeName}",
            )
        }
        startForegroundService(hydration.trip.routeName)
        startDeviceGpsUpdates()
        flushOfflineQueue(hydration.trip.id)
    }

    fun openManualStudentPopup(student: TripStudent) {
        _state.update { it.copy(activePopupStudent = student, activePopupSource = "MANUAL") }
    }

    fun dismissPopup() {
        val st = _state.value.activePopupStudent
        val tripId = _state.value.activeTripData?.trip?.id
        if (st != null && tripId != null) {
            dismissedGeofenceKeys.add("${tripId}:${st.studentId}:${st.currentStatus}")
        }
        _state.update { it.copy(activePopupStudent = null) }
    }

    fun confirmStudentStatus(student: TripStudent, eventType: String, notes: String? = null) {
        val tripData = _state.value.activeTripData ?: return
        val source = _state.value.activePopupSource
        val req = RecordEventRequest(
            studentId = student.studentId,
            eventType = eventType,
            latitude = _state.value.currentLat,
            longitude = _state.value.currentLng,
            confirmationSource = source,
            syncStatus = "SYNCED",
            eventTimestamp = Instant.now().toString(),
            notes = notes,
        )

        viewModelScope.launch {
            _state.update { it.copy(activePopupStudent = null, error = null) }
            try {
                val res = api.recordStudentEvent(tripData.trip.id, req)
                if (!res.isSuccessful) {
                    _state.update { it.copy(error = NetworkClient.extractErrorMessage(res)) }
                    return@launch
                }
                dismissedGeofenceKeys.add("${tripData.trip.id}:${student.studentId}:${student.currentStatus}")
                val refreshed = api.getTrip(tripData.trip.id)
                if (refreshed.isSuccessful && refreshed.body() != null) {
                    _state.update {
                        it.copy(
                            activeTripData = refreshed.body(),
                            statusBanner = "${student.fullName}: ${eventType.replace('_', ' ')} ($source)",
                        )
                    }
                }
            } catch (_: Exception) {
                // Offline fallback: store event locally and update UI optimistically
                offlineQueue.enqueue(tripData.trip.id, req)
                val updatedStudents = tripData.students.map { s ->
                    if (s.studentId == student.studentId) s.copy(currentStatus = eventType) else s
                }
                _state.update {
                    it.copy(
                        activeTripData = tripData.copy(students = updatedStudents),
                        offlineQueueCount = offlineQueue.count(),
                        statusBanner = "Offline mode: queued ${student.fullName} ($eventType) for sync",
                    )
                }
            }
        }
    }

    fun flushOfflineQueue(tripId: String) {
        val queued = offlineQueue.getAll().filter { it.tripId == tripId }
        if (queued.isEmpty()) return

        viewModelScope.launch {
            try {
                val res = api.recordBatchEvents(
                    tripId,
                    RecordBatchEventsRequest(queued.map { it.event }),
                )
                if (res.isSuccessful) {
                    offlineQueue.removeForTrip(tripId)
                    val refreshed = api.getTrip(tripId)
                    _state.update {
                        it.copy(
                            offlineQueueCount = offlineQueue.count(),
                            activeTripData = refreshed.body() ?: it.activeTripData,
                            statusBanner = "Synced ${queued.size} offline event(s) to backend",
                        )
                    }
                }
            } catch (_: Exception) {
            }
        }
    }

    fun completeTrip(forceException: Boolean = false, reason: String? = null) {
        val tripData = _state.value.activeTripData ?: return
        viewModelScope.launch {
            _state.update { it.copy(loading = true, error = null) }
            try {
                flushOfflineQueue(tripData.trip.id)
                val res = api.endTrip(
                    tripData.trip.id,
                    EndTripRequest(
                        forceException = forceException,
                        reason = reason,
                        latitude = _state.value.currentLat,
                        longitude = _state.value.currentLng,
                    ),
                )
                if (res.code() == 409) {
                    val unresolved = tripData.students.filter {
                        it.currentStatus in listOf("SCHEDULED", "PENDING", "PICKED_UP", "PICKED_FROM_SCHOOL")
                    }
                    _state.update { it.copy(loading = false, unresolvedWarning = unresolved) }
                    return@launch
                }
                if (!res.isSuccessful) {
                    _state.update { it.copy(loading = false, error = NetworkClient.extractErrorMessage(res)) }
                    return@launch
                }
                stopTrackingAndService()
                _state.update {
                    it.copy(
                        loading = false,
                        activeTripData = null,
                        unresolvedWarning = null,
                        statusBanner = if (forceException) "Trip closed with logged exception" else "Trip completed cleanly",
                    )
                }
                refreshDashboard()
            } catch (e: Exception) {
                _state.update { it.copy(loading = false, error = "Failed to end trip: ${e.message}") }
            }
        }
    }

    fun dismissUnresolvedDialog() {
        _state.update { it.copy(unresolvedWarning = null) }
    }

    fun reportEmergency(emergencyType: String, description: String) {
        val tripId = _state.value.activeTripData?.trip?.id
        viewModelScope.launch {
            try {
                val res = api.reportEmergency(
                    EmergencyRequest(
                        tripId = tripId,
                        emergencyType = emergencyType,
                        severity = if (emergencyType in listOf("VEHICLE_BREAKDOWN", "SOS")) "CRITICAL" else "HIGH",
                        description = description,
                        latitude = _state.value.currentLat,
                        longitude = _state.value.currentLng,
                    ),
                )
                if (res.isSuccessful) {
                    _state.update {
                        it.copy(statusBanner = "Alert sent to School & Vendor: ${emergencyType.replace('_', ' ')}")
                    }
                } else {
                    _state.update { it.copy(error = NetworkClient.extractErrorMessage(res)) }
                }
            } catch (e: Exception) {
                _state.update { it.copy(error = "Alert failed: ${e.message}") }
            }
        }
    }

    fun sendLocationUpdate(lat: Double, lng: Double, speedKmh: Double = 24.0, accuracyM: Double = 8.0) {
        val tripData = _state.value.activeTripData ?: return
        _state.update { it.copy(currentLat = lat, currentLng = lng, speedKmh = speedKmh, accuracyM = accuracyM) }

        viewModelScope.launch {
            try {
                val res = api.sendLocation(
                    LocationPingRequest(
                        tripId = tripData.trip.id,
                        latitude = lat,
                        longitude = lng,
                        speedKmh = speedKmh,
                        accuracyM = accuracyM,
                        recordedAt = Instant.now().toString(),
                    ),
                )
                if (res.isSuccessful && res.body() != null) {
                    val body = res.body()!!
                    _state.update {
                        it.copy(
                            lowAccuracyWarning = body.lowAccuracyWarning,
                            routeDeviation = body.routeDeviation,
                            nextStop = body.nextStop,
                            etaToDestinationMin = body.etaToDestinationMin,
                        )
                    }
                    checkGeofencePopup(tripData.trip.id, body.geofenceMatches, tripData.students)
                }
            } catch (_: Exception) {
                // Local geofence fallback even when network is offline
                val localMatches = GeofenceEngine.detectLocalGeofenceMatches(
                    lat,
                    lng,
                    tripData.trip.direction,
                    tripData.students,
                )
                checkGeofencePopup(tripData.trip.id, localMatches, tripData.students)
            }
        }
    }

    private fun checkGeofencePopup(
        tripId: String,
        matches: List<GeofenceMatch>,
        students: List<TripStudent>,
    ) {
        if (_state.value.activePopupStudent != null) return
        for (m in matches) {
            val student = students.find { it.studentId == m.studentId } ?: continue
            val key = "$tripId:${student.studentId}:${student.currentStatus}"
            if (!dismissedGeofenceKeys.contains(key)) {
                _state.update {
                    it.copy(
                        activePopupStudent = student,
                        activePopupSource = "GEOFENCE_AUTO",
                        statusBanner = "Geofence entered (${m.distanceMeters}m): ${m.stopName}",
                    )
                }
                break
            }
        }
    }

    fun stepToNextStopDemo() {
        val tripData = _state.value.activeTripData ?: return
        val nextPending = tripData.students.firstOrNull {
            val key = "${tripData.trip.id}:${it.studentId}:${it.currentStatus}"
            !dismissedGeofenceKeys.contains(key) &&
                if (tripData.trip.direction == "MORNING") {
                    it.currentStatus == "SCHEDULED" || it.currentStatus == "PENDING"
                } else {
                    it.currentStatus == "PICKED_FROM_SCHOOL"
                }
        }
        val targetLat = nextPending?.stopLat ?: tripData.trip.destLat
        val targetLng = nextPending?.stopLng ?: tripData.trip.destLng
        sendLocationUpdate(targetLat, targetLng, speedKmh = 14.0, accuracyM = 6.0)
    }

    fun toggleRouteAutoSimulator() {
        if (_state.value.isSimulating) {
            simulatorJob?.cancel()
            simulatorJob = null
            _state.update { it.copy(isSimulating = false) }
            return
        }
        val tripData = _state.value.activeTripData ?: return
        _state.update { it.copy(isSimulating = true) }

        simulatorJob = viewModelScope.launch {
            val waypoints = buildList {
                add(tripData.trip.startLat to tripData.trip.startLng)
                tripData.stops.forEach { add(it.latitude to it.longitude) }
                add(tripData.trip.destLat to tripData.trip.destLng)
            }
            for (i in 0 until waypoints.lastIndex) {
                val (aLat, aLng) = waypoints[i]
                val (bLat, bLng) = waypoints[i + 1]
                for (step in 1..4) {
                    if (_state.value.activeTripData == null) return@launch
                    val t = step / 4.0
                    val lat = aLat + (bLat - aLat) * t
                    val lng = aLng + (bLng - aLng) * t
                    sendLocationUpdate(lat, lng, speedKmh = 26.0, accuracyM = 7.0)
                    delay(2500)
                }
            }
            _state.update { it.copy(isSimulating = false) }
        }
    }

    @SuppressLint("MissingPermission")
    private fun startDeviceGpsUpdates() {
        if (locationCallback != null) return
        val req = LocationRequest.Builder(Priority.PRIORITY_HIGH_ACCURACY, 5000L)
            .setMinUpdateIntervalMillis(3000L)
            .build()
        val cb = object : LocationCallback() {
            override fun onLocationResult(result: LocationResult) {
                val loc = result.lastLocation ?: return
                if (!_state.value.isSimulating) {
                    sendLocationUpdate(
                        loc.latitude,
                        loc.longitude,
                        speedKmh = (loc.speed * 3.6).toDouble(),
                        accuracyM = loc.accuracy.toDouble(),
                    )
                }
            }
        }
        locationCallback = cb
        try {
            fusedClient.requestLocationUpdates(req, cb, Looper.getMainLooper())
        } catch (_: SecurityException) {
            // Permission not granted yet; demo simulator remains available
        }
    }

    private fun startForegroundService(routeName: String) {
        val ctx = getApplication<Application>()
        val intent = Intent(ctx, DriverLocationService::class.java).apply {
            putExtra(DriverLocationService.EXTRA_ROUTE_NAME, routeName)
        }
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                ctx.startForegroundService(intent)
            } else {
                ctx.startService(intent)
            }
        } catch (_: Exception) {
        }
    }

    private fun stopTrackingAndService() {
        simulatorJob?.cancel()
        simulatorJob = null
        locationCallback?.let { fusedClient.removeLocationUpdates(it) }
        locationCallback = null
        val ctx = getApplication<Application>()
        ctx.stopService(Intent(ctx, DriverLocationService::class.java))
    }

    fun clearBanner() {
        _state.update { it.copy(statusBanner = null, error = null) }
    }

    override fun onCleared() {
        super.onCleared()
        stopTrackingAndService()
    }
}
