package com.schoolmobility.app.school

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

data class SchoolUiState(
    val isLoggedIn: Boolean = false,
    val baseUrl: String = SessionManager.DEFAULT_BASE_URL,
    val supabaseUrl: String = "",
    val supabaseAnonKey: String = "",
    val isSupabaseMode: Boolean = false,
    val user: UserProfile? = null,
    val overview: SchoolOverviewResponse? = null,
    val loading: Boolean = false,
    val messageBanner: String? = null,
    val error: String? = null,
)

class SchoolViewModel(application: Application) : AndroidViewModel(application) {
    private val session = SessionManager(application)
    private var api = NetworkClient.createApi(session)
    private var pollingJob: Job? = null

    private val _state = MutableStateFlow(
        SchoolUiState(
            isLoggedIn = session.token != null && session.getUser()?.role == "SCHOOL_ADMIN",
            baseUrl = session.baseUrl,
            supabaseUrl = session.supabaseUrl,
            supabaseAnonKey = session.supabaseAnonKey,
            isSupabaseMode = session.isSupabaseMode,
            user = session.getUser(),
        ),
    )
    val state: StateFlow<SchoolUiState> = _state.asStateFlow()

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
                if (body.user.role !in listOf("SCHOOL_ADMIN", "SUPER_ADMIN")) {
                    _state.update {
                        it.copy(loading = false, error = "Account role is ${body.user.role}. School Admin credentials required.")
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
        _state.value = SchoolUiState(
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
                val res = api.getSchoolOverview()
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

    fun resolveEmergency(emergencyId: String, notes: String = "Resolved by School Admin") {
        viewModelScope.launch {
            try {
                val res = api.resolveEmergency(emergencyId, ResolveEmergencyRequest(notes))
                if (res.isSuccessful) {
                    _state.update { it.copy(messageBanner = "Emergency alert marked resolved") }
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
