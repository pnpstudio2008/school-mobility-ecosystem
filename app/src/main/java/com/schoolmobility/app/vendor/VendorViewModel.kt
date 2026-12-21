package com.schoolmobility.app.vendor

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.schoolmobility.core.model.*
import com.schoolmobility.core.network.NetworkClient
import com.schoolmobility.core.network.SessionManager
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch

data class VendorUiState(
    val isLoggedIn: Boolean = false,
    val baseUrl: String = SessionManager.DEFAULT_BASE_URL,
    val supabaseUrl: String = "",
    val supabaseAnonKey: String = "",
    val isSupabaseMode: Boolean = false,
    val user: UserProfile? = null,
    val overview: VendorOverviewResponse? = null,
    val loading: Boolean = false,
    val messageBanner: String? = null,
    val error: String? = null,
)

class VendorViewModel(application: Application) : AndroidViewModel(application) {
    private val session = SessionManager(application)
    private var api = NetworkClient.createApi(session)
    private var pollingJob: Job? = null

    private val _state = MutableStateFlow(
        VendorUiState(
            isLoggedIn = session.token != null && session.getUser()?.role == "VENDOR",
            baseUrl = session.baseUrl,
            supabaseUrl = session.supabaseUrl,
            supabaseAnonKey = session.supabaseAnonKey,
            isSupabaseMode = session.isSupabaseMode,
            user = session.getUser(),
        ),
    )
    val state: StateFlow<VendorUiState> = _state.asStateFlow()

    init {
        if (_state.value.isLoggedIn) {
            refreshOverview()
            startPolling()
        }
    }

    fun updateBaseUrl(url: String) {
        session.baseUrl = url
        session.forceLocalBackend = true
        api = NetworkClient.createApi(session)
        _state.update { it.copy(baseUrl = session.baseUrl, isSupabaseMode = session.isSupabaseMode) }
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
                if (body.user.role != "VENDOR") {
                    _state.update {
                        it.copy(loading = false, error = "Account role is ${body.user.role}. Transport Vendor credentials required.")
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
                refreshOverview()
                startPolling()
            } catch (e: Exception) {
                _state.update { it.copy(loading = false, error = "Connection failed: ${e.message}") }
            }
        }
    }

    fun logout() {
        pollingJob?.cancel()
        pollingJob = null
        session.clear()
        _state.value = VendorUiState(
            baseUrl = session.baseUrl,
            supabaseUrl = session.supabaseUrl,
            supabaseAnonKey = session.supabaseAnonKey,
            isSupabaseMode = session.isSupabaseMode,
        )
    }

    fun refreshOverview(silent: Boolean = false) {
        viewModelScope.launch {
            if (!silent) {
                _state.update { it.copy(loading = true, error = null) }
            }
            try {
                val res = api.getVendorOverview()
                if (res.isSuccessful && res.body() != null) {
                    _state.update { it.copy(overview = res.body(), loading = false) }
                } else if (!silent) {
                    _state.update { it.copy(loading = false, error = NetworkClient.extractErrorMessage(res)) }
                }
            } catch (e: Exception) {
                if (!silent) {
                    _state.update { it.copy(loading = false, error = e.message ?: "Refresh failed") }
                }
            }
        }
    }

    fun addDriver(request: AddVendorDriverRequest) {
        viewModelScope.launch {
            _state.update { it.copy(loading = true, error = null, messageBanner = null) }
            try {
                val res = api.addVendorDriver(request)
                if (res.isSuccessful && res.body() != null) {
                    _state.update {
                        it.copy(
                            overview = res.body(),
                            loading = false,
                            messageBanner = "Driver ${request.fullName} added to your fleet",
                        )
                    }
                } else {
                    _state.update { it.copy(loading = false, error = NetworkClient.extractErrorMessage(res)) }
                }
            } catch (e: Exception) {
                _state.update { it.copy(loading = false, error = "Failed to add driver: ${e.message}") }
            }
        }
    }

    fun assignDriverVehicle(driverId: String, vehicleId: String?, driverName: String) {
        viewModelScope.launch {
            _state.update { it.copy(loading = true, error = null, messageBanner = null) }
            try {
                val res = api.assignVendorDriverVehicle(AssignDriverVehicleRequest(driverId, vehicleId))
                if (res.isSuccessful && res.body() != null) {
                    _state.update {
                        it.copy(
                            overview = res.body(),
                            loading = false,
                            messageBanner = "Updated van/bus assignment for $driverName",
                        )
                    }
                } else {
                    _state.update { it.copy(loading = false, error = NetworkClient.extractErrorMessage(res)) }
                }
            } catch (e: Exception) {
                _state.update { it.copy(loading = false, error = "Assignment failed: ${e.message}") }
            }
        }
    }

    fun resolveEmergency(emergencyId: String, notes: String = "Handled by vendor") {
        viewModelScope.launch {
            try {
                val res = api.resolveEmergency(emergencyId, ResolveEmergencyRequest(notes))
                if (res.isSuccessful) {
                    _state.update { it.copy(messageBanner = "Alert marked resolved") }
                    refreshOverview(silent = true)
                } else {
                    _state.update { it.copy(error = NetworkClient.extractErrorMessage(res)) }
                }
            } catch (e: Exception) {
                _state.update { it.copy(error = e.message) }
            }
        }
    }

    fun clearBanner() {
        _state.update { it.copy(messageBanner = null, error = null) }
    }

    private fun startPolling() {
        pollingJob?.cancel()
        pollingJob = viewModelScope.launch {
            while (isActive && _state.value.isLoggedIn) {
                delay(8000L)
                refreshOverview(silent = true)
            }
        }
    }

    override fun onCleared() {
        super.onCleared()
        pollingJob?.cancel()
    }
}
